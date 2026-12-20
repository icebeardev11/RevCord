# RevCord Rust Backend (`axum` + `tokio` + `sqlx`)

High-performance async Rust API service compatible with the existing RevCord PostgreSQL database, signed `rc_sid` session cookies, `Bearer` API keys, and Node.js `scrypt` password hashes.

> **Note:** The existing Vercel Node.js deployment (`api/index.mjs` + `src/`) stays untouched and live. Run this crate on **Docker / Railway / Render / VPS** or behind a reverse proxy.

## Endpoints
- `GET /health` — DB readiness & runtime check (`runtime: "rust-axum"`)
- `GET /api/v1/stats` — Live server, owner, and member counts
- `GET /api/v1/auth/me` — Authenticated user profile + real client IP (`cf-connecting-ip`, `x-forwarded-for`, `x-real-ip`)
- `GET /api/v1/servers` — List authenticated user's active servers
- `GET /api/v1/servers/:id/members?limit=50&offset=0&q=` — Paginated/searchable member listing (owner-scoped)
- `GET /api/v1/pull/estimate?members=500&delay=1` — Pull duration estimator

## Run Locally
```bash
# Install Rust (if not installed)
winget install Rustlang.Rustup

cd rust-backend
cp ../.env .env
cargo run --release
```

## Run with Docker
```bash
cd rust-backend
docker build -t revcord-rust .
docker run -p 8080:8080 --env-file ../.env revcord-rust
```
