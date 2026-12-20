use axum::{
    extract::{Path, Query, State},
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::Row;

use crate::{
    db,
    error::AppError,
    security::{extract_cookie, get_client_ip, verify_signed_cookie},
    AppState,
};

pub async fn health(State(state): State<AppState>) -> impl IntoResponse {
    let db_ok = sqlx::query("SELECT 1").execute(&state.pool).await.is_ok();
    let status = if db_ok {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };
    (
        status,
        Json(json!({
            "ok": db_ok,
            "service": state.cfg.app_name,
            "runtime": "rust-axum",
            "version": env!("CARGO_PKG_VERSION"),
            "timestamp": chrono::Utc::now().to_rfc3339()
        })),
    )
}

pub async fn public_stats(State(state): State<AppState>) -> Result<impl IntoResponse, AppError> {
    let stats = db::fetch_public_stats(&state.pool).await?;
    Ok(Json(json!({
        "ok": true,
        "data": stats
    })))
}

async fn require_auth_user(state: &AppState, headers: &HeaderMap) -> Result<i64, AppError> {
    // Support either `Authorization: Bearer <api_key>` or signed `rc_sid` cookie
    if let Some(auth) = headers.get(header::AUTHORIZATION).and_then(|h| h.to_str().ok()) {
        if let Some(token) = auth.strip_prefix("Bearer ").map(str::trim) {
            if !token.is_empty() {
                let row = sqlx::query("SELECT user_id FROM api_keys WHERE key_hash = encode(sha256($1::bytea), 'hex')")
                    .bind(token)
                    .fetch_optional(&state.pool)
                    .await?;
                if let Some(r) = row {
                    if let Ok(uid) = r.try_get::<i64, _>("user_id") {
                        return Ok(uid);
                    }
                }
            }
        }
    }

    let raw_cookie = extract_cookie(headers, "rc_sid").ok_or(AppError::Unauthorized)?;
    let decoded = raw_cookie.replace("%2E", ".");
    let sid = verify_signed_cookie(&decoded, &state.cfg.session_secret)
        .ok_or(AppError::Unauthorized)?;
    db::load_session_user_id(&state.pool, &sid)
        .await?
        .ok_or(AppError::Unauthorized)
}

pub async fn auth_me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<impl IntoResponse, AppError> {
    let user_id = require_auth_user(&state, &headers).await?;
    let row = sqlx::query("SELECT id, username, email, admin FROM users WHERE id = $1")
        .bind(user_id)
        .fetch_optional(&state.pool)
        .await?
        .ok_or(AppError::Unauthorized)?;

    let ip = get_client_ip(&headers, state.cfg.use_cloudflare);
    Ok(Json(json!({
        "ok": true,
        "user": {
            "id": row.try_get::<i64, _>("id").unwrap_or(user_id),
            "username": row.try_get::<String, _>("username").unwrap_or_default(),
            "email": row.try_get::<String, _>("email").unwrap_or_default(),
            "admin": row.try_get::<i64, _>("admin").unwrap_or(0) != 0,
        },
        "clientIp": ip
    })))
}

#[derive(Serialize)]
struct ServerDto {
    id: i64,
    name: String,
    guildid: Option<String>,
    pic: Option<String>,
}

pub async fn list_servers(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<impl IntoResponse, AppError> {
    let user_id = require_auth_user(&state, &headers).await?;
    let rows = sqlx::query(
        r#"
        SELECT id, name, guildid, pic
        FROM servers
        WHERE owner = $1 AND deleted_at IS NULL
        ORDER BY id DESC
        "#,
    )
    .bind(user_id)
    .fetch_all(&state.pool)
    .await?;

    let servers: Vec<ServerDto> = rows
        .into_iter()
        .map(|r| ServerDto {
            id: r.try_get("id").unwrap_or(0),
            name: r.try_get("name").unwrap_or_default(),
            guildid: r.try_get("guildid").ok(),
            pic: r.try_get("pic").ok(),
        })
        .collect();

    Ok(Json(json!({ "ok": true, "servers": servers })))
}

#[derive(Deserialize)]
pub struct MemberQuery {
    pub limit: Option<i64>,
    pub offset: Option<i64>,
    pub q: Option<String>,
}

pub async fn list_server_members(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(server_id): Path<i64>,
    Query(params): Query<MemberQuery>,
) -> Result<impl IntoResponse, AppError> {
    let user_id = require_auth_user(&state, &headers).await?;

    // Verify ownership before reading members
    let owns = sqlx::query("SELECT id FROM servers WHERE id = $1 AND owner = $2 AND deleted_at IS NULL")
        .bind(server_id)
        .bind(user_id)
        .fetch_optional(&state.pool)
        .await?;
    if owns.is_none() {
        return Err(AppError::Forbidden);
    }

    let limit = params.limit.unwrap_or(50).clamp(1, 250);
    let offset = params.offset.unwrap_or(0).max(0);
    let search = params.q.unwrap_or_default().trim().to_string();

    let rows = if search.is_empty() {
        sqlx::query(
            r#"
            SELECT id, userid, username, country, status
            FROM members
            WHERE server = $1
            ORDER BY id DESC
            LIMIT $2 OFFSET $3
            "#,
        )
        .bind(server_id)
        .bind(limit)
        .bind(offset)
        .fetch_all(&state.pool)
        .await?
    } else {
        let pattern = format!("%{}%", search);
        sqlx::query(
            r#"
            SELECT id, userid, username, country, status
            FROM members
            WHERE server = $1 AND (userid ILIKE $2 OR username ILIKE $2)
            ORDER BY id DESC
            LIMIT $3 OFFSET $4
            "#,
        )
        .bind(server_id)
        .bind(pattern)
        .bind(limit)
        .bind(offset)
        .fetch_all(&state.pool)
        .await?
    };

    let members: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|r| {
            json!({
                "id": r.try_get::<i64, _>("id").unwrap_or(0),
                "userid": r.try_get::<String, _>("userid").unwrap_or_default(),
                "username": r.try_get::<String, _>("username").unwrap_or_default(),
                "country": r.try_get::<String, _>("country").unwrap_or_default(),
                "status": r.try_get::<String, _>("status").unwrap_or_default(),
            })
        })
        .collect();

    Ok(Json(json!({
        "ok": true,
        "count": members.len(),
        "members": members
    })))
}

#[derive(Deserialize)]
pub struct PullEstimateQuery {
    pub members: Option<f64>,
    pub delay: Option<f64>,
}

pub async fn pull_estimate(Query(q): Query<PullEstimateQuery>) -> impl IntoResponse {
    let members = q.members.unwrap_or(500.0).clamp(0.0, 500_000.0);
    let delay = q.delay.unwrap_or(1.0).clamp(0.0, 60.0);
    let total_seconds = (members * (delay + 0.15)).round() as u64;
    let hours = total_seconds / 3600;
    let minutes = (total_seconds % 3600) / 60;
    let seconds = total_seconds % 60;

    Json(json!({
        "ok": true,
        "members": members as u64,
        "delaySeconds": delay,
        "totalSeconds": total_seconds,
        "formatted": if hours > 0 {
            format!("{}h {}m {}s", hours, minutes, seconds)
        } else {
            format!("{}m {}s", minutes, seconds)
        }
    }))
}
