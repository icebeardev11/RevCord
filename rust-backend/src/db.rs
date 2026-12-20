use sqlx::{postgres::PgPoolOptions, PgPool, Row};
use std::time::Duration;

pub async fn init_pool(database_url: &str) -> Result<PgPool, sqlx::Error> {
    let pool = PgPoolOptions::new()
        .max_connections(16)
        .min_connections(2)
        .acquire_timeout(Duration::from_secs(10))
        .idle_timeout(Duration::from_secs(300))
        .connect(database_url)
        .await?;

    // Fast readiness check
    sqlx::query("SELECT 1").execute(&pool).await?;
    Ok(pool)
}

#[derive(serde::Serialize)]
pub struct PublicStats {
    pub servers: i64,
    pub users: i64,
    pub members: i64,
}

pub async fn fetch_public_stats(pool: &PgPool) -> Result<PublicStats, sqlx::Error> {
    let row = sqlx::query(
        r#"
        SELECT
          (SELECT COUNT(*) FROM servers WHERE deleted_at IS NULL) AS servers,
          (SELECT COUNT(*) FROM users) AS users,
          (SELECT COUNT(*) FROM members) AS members
        "#,
    )
    .fetch_one(pool)
    .await?;

    Ok(PublicStats {
        servers: row.try_get("servers").unwrap_or(0),
        users: row.try_get("users").unwrap_or(0),
        members: row.try_get("members").unwrap_or(0),
    })
}

pub async fn load_session_user_id(pool: &PgPool, sid: &str) -> Result<Option<i64>, sqlx::Error> {
    let now_ms = chrono::Utc::now().timestamp_millis();
    let row = sqlx::query("SELECT data, expires_at FROM sessions WHERE sid = $1")
        .bind(sid)
        .fetch_optional(pool)
        .await?;

    let Some(row) = row else {
        return Ok(None);
    };
    let expires_at: i64 = row.try_get("expires_at").unwrap_or(0);
    if expires_at <= now_ms {
        return Ok(None);
    }
    let raw_data: String = row.try_get("data").unwrap_or_default();
    let Ok(json): Result<serde_json::Value, _> = serde_json::from_str(&raw_data) else {
        return Ok(None);
    };
    Ok(json.get("userId").and_then(|v| v.as_i64()))
}
