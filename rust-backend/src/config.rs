use std::env;
use url::Url;

#[derive(Clone, Debug)]
pub struct AppConfig {
    pub app_name: String,
    pub host: String,
    pub port: u16,
    pub database_url: String,
    pub session_secret: String,
    pub discord_client_id: String,
    pub discord_client_secret: String,
    pub use_cloudflare: bool,
    pub static_dir: String,
}

impl AppConfig {
    pub fn from_env() -> Result<Self, String> {
        let _ = dotenvy::dotenv();

        let raw_db = env::var("DATABASE_URL_POOLED")
            .or_else(|_| env::var("DATABASE_URL"))
            .or_else(|_| env::var("POSTGRES_URL"))
            .map_err(|_| "DATABASE_URL (or DATABASE_URL_POOLED / POSTGRES_URL) is required".to_string())?;

        let session_secret = env::var("SESSION_SECRET")
            .unwrap_or_else(|_| "change-me-in-production-32-bytes-minimum".to_string());

        let port = env::var("PORT")
            .ok()
            .and_then(|v| v.parse::<u16>().ok())
            .unwrap_or(8080);

        Ok(Self {
            app_name: env::var("APP_NAME").unwrap_or_else(|_| "RevCord".to_string()),
            host: env::var("HOST").unwrap_or_else(|_| "0.0.0.0".to_string()),
            port,
            database_url: normalize_pg_ssl(&raw_db),
            session_secret,
            discord_client_id: env::var("DISCORD_CLIENT_ID").unwrap_or_default(),
            discord_client_secret: env::var("DISCORD_CLIENT_SECRET").unwrap_or_default(),
            use_cloudflare: matches!(
                env::var("USE_CLOUDFLARE").unwrap_or_default().to_lowercase().as_str(),
                "1" | "true" | "yes" | "on"
            ),
            static_dir: env::var("STATIC_DIR").unwrap_or_else(|_| "../website source".to_string()),
        })
    }
}

/// Normalize weak/ambiguous sslmode query params to `verify-full`.
pub fn normalize_pg_ssl(raw: &str) -> String {
    match Url::parse(raw) {
        Ok(mut url) => {
            let pairs: Vec<(String, String)> = url
                .query_pairs()
                .map(|(k, v)| {
                    if k.eq_ignore_ascii_case("sslmode") {
                        let lower = v.to_lowercase();
                        if matches!(lower.as_str(), "require" | "prefer" | "verify-ca") {
                            return (k.into_owned(), "verify-full".to_string());
                        }
                    }
                    (k.into_owned(), v.into_owned())
                })
                .collect();
            if !pairs.is_empty() {
                url.query_pairs_mut().clear().extend_pairs(pairs);
            }
            url.to_string()
        }
        Err(_) => raw.to_string(),
    }
}
