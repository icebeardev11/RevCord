# AGENT.md — RevCord Developer & Agent Handoff Guide

> **Last Updated:** `2026-12-21 16:06 IST` (`2026-12-21T10:36:26Z`)  
> **Latest Commit:** `26c4904` (`main` → `https://github.com/icebeardev11/RevCord.git`)  
> **Production Host:** Vercel Serverless (`api/index.mjs` → `src/server.mjs`)

---

## 1. Architecture & Stack

- **Web Portal & API:** Pure Node.js ESM (`>=20`), zero frontend build step, SSR HTML templates in `src/*.mjs`.
- **Database:** Auto-switches between **PostgreSQL** (`DATABASE_URL_POOLED` / `DATABASE_URL` / `POSTGRES_URL`) on Vercel and local **SQLite** (`node:sqlite`, `data/revcord.db`).
  - `db.run()` returns `{ changes, lastInsertRowid }` on **both** PostgreSQL and SQLite — used for atomic race-free updates.
  - `normalizePgConnectionString()` in `src/db.mjs` upgrades `sslmode=require|prefer|verify-ca` to `verify-full`.
- **Multi-Bot Discord Gateway:** `src/bot.mjs` (runs on Railway / Render / VPS / Docker, **NOT** on Vercel serverless). Boots bots in parallel batches of 4, auto-syncs every 5 minutes, marks invalid tokens `status='invalid'`, and exposes `getBotGatewayStats()`.
- **Optional Rust Backend:** `rust-backend/` (`axum 0.7` + `tokio` + `sqlx` + `tower-http`, Dockerfile included). Note: `cargo` was not installed on the local Windows machine, so compile via Docker or after `winget install Rustlang.Rustup`.
- **UI System:** **Obsidian & Mint** dark theme + **Vercel/Linear Zinc** light theme (`website source/styles/revcord.css`), `Inter` + `Outfit` + `JetBrains Mono`, **Chart.js 4.4.7** smooth area chart.

---

## 2. Core File Map

| File | Purpose |
|------|---------|
| `api/index.mjs` | Vercel serverless entry point → `handleWebRequest` |
| `src/server.mjs` | HTTP router, static serving (ETag/304/cache), auth wall, all API/dashboard/market/admin routes |
| `src/db.mjs` | SQLite/PostgreSQL adapter, schema migrations, advisory lock, hot composite indexes |
| `src/security.mjs` | `esc()`, `sanitize()`, `scrypt` password hashing, CSRF, `isAdminUser()`, `getClientIp()` (`cf-connecting-ip`, `x-forwarded-for`, `x-real-ip`) |
| `src/views.mjs` | `pageHead()` (**cache-buster `?v=` lives here!**), `renderAppShell()`, Login/Register (Google & Discord; **Apple removed**), animated `/v/:server` verify page + Turnstile captcha |
| `src/landing-views.mjs` | Layered animated Obsidian & Mint hero + restored original sections (`#workflow`, `#tools`, `#security`, `#teams`, `#faq`, CTA) |
| `src/dashboard-views.mjs` | 4-KPI Dashboard + Chart.js chart, Members table (+ `Check Deauth Live` button & inline IP/Country/Browser/Email/Nitro), dedicated `/dashboard/pull/:jobId` live console page |
| `src/server-settings-view.mjs` | Tabbed settings (`General`, `Customize` w/ real animated `/v/:server` live preview, `Security`, `Firewall`, `Messages` w/ live Discord CV2 preview + placeholder chips, simplified 3-step `Extra` tab) |
| `src/marketplace.mjs` | `ADMIN_LTC_ADDRESS`, `PLATFORM_FEE_RATE` (13%), `MIN_SELL_MEMBERS` (100), `DEMO_LISTING`, Seller dashboard (`/dashboard/market`), read-only Ledger (`/dashboard/market/ledger`), minimal Public Marketplace (`/market`), LTC Checkout, Order Status w/ Bot Invite + Live Pull Console, Admin Market section |
| `src/ltc-verify.mjs` | 60s cached `fetchLtcPriceUsd()` (CoinGecko → Coinbase) + strict `verifyLtcTransaction()` (LitecoinSpace → BlockCypher, exact address + 2% slippage + `MIN_CONFIRMATIONS = 3`) |
| `src/discord-api.mjs` | Role/channel/guild fetch (`cache: 'no-store'`), `fetchBotProfile()`, `sendWebhookMessage()` (`?with_components=true`), smart role-fallback `addUserToGuild()`, `pullServerMembers()` (strict `authorized=1` + non-empty tokens, detects `[30001]` max 100 servers, streams logs), `checkServerDeauthLive()` (20x parallel) |
| `src/bot.mjs` | Batched multi-bot Discord gateway + CV2 `/verify-embed` |
| `src/mailer.mjs` | SMTP / Resend / Mailjet email transport |
| `src/oauth-providers.mjs` | Google/Discord OAuth2 login helpers (fixed `banned != null` bug) |
| `website source/styles/revcord.css` | All design tokens, dark/light themes, hero/verify/dashboard animations |
| `website source/assets/revcord.js` | Chart.js init, safe scroll reveal, pull modal redirect to `/dashboard/pull/:jobId`, UI helpers |

---

## 3. Critical Business & Security Rules

1. **Admin Access:** Always use **`isAdminUser(user)`** (`user.admin === true || Number(user.admin) === 1`) — never bare `Boolean(user.admin)`. First registered user on an empty DB gets `admin = 1`.
2. **Sessions:** Persistent **30-day** `rc_sid` cookie (`Max-Age=2592000`, `Expires`, `HttpOnly`, `SameSite=Lax`) with sliding renewal when `< 15 days` remain. Set a fixed `SESSION_SECRET` env var on Vercel.
3. **Member Email & IP:** `collect_email` defaults to **`1`**; OAuth requests `identify email guilds.join` unless explicitly disabled (`0`). `getClientIp()` reads `x-forwarded-for` / `x-real-ip` on Vercel.
4. **Verification Page (`/v/:server`):** Uses **animated Turnstile captcha** (zero external keys needed) when `require_captcha = 1`; **`Opt Out` button intentionally removed** per owner request.
5. **Discord Verify Panel:** Uses **Components V2 (`flags: 32768`, no legacy `embeds`)** sent via **Webhook (`?with_components=true`) with live bot username & avatar** (falls back to direct bot message if `Manage Webhooks` missing).
6. **Marketplace & Payments:**
   - Minimum **100 authorized members** required to list.
   - **13% platform fee** / **87% seller net** credited automatically after strict LTC verification.
   - Admin LTC wallet: `LbmwwCBoiuYuRwXqELLxx12p8SGvhvTp3V`.
   - Strict checkout: rejects invalid/duplicate/wrong-address/underpaid TXIDs before order creation; requires **3 confirmations** on Litecoin mainnet to approve & unlock buyer pull.
   - Atomic DB updates (`WHERE ... AND status = 'pending'` / `market_balance > 0` checking `changes === 1`) prevent double-credit/double-payout.
   - `/dashboard/market/ledger` is strictly **GET-only (`405` otherwise)** and owner-scoped (`LOWER(seller) = LOWER(currentUser.username)`).
   - `DEMO_LISTING` (`id: 0`) shows on `/market` only when zero real listings exist.
7. **Pulls & Deauth:** `pullServerMembers()` strictly excludes deauthorized or empty-token members. Clicking `Start Pulling` redirects straight to **`/dashboard/pull/:jobId`** live console.

---

## 4. Gotchas for the Next Agent

- **ALWAYS bump `?v=...` in `src/views.mjs` (`pageHead()`)** whenever editing `website source/styles/revcord.css` or `website source/assets/revcord.js`! Static files are served with `Cache-Control: public, max-age=86400`, so skipping the version bump causes browsers to serve stale CSS/JS.
- **Do NOT add dark hardcoded hexes without matching `[data-theme="light"]` overrides** — Light Mode uses the **Vercel/Linear neutral zinc & white palette** (`#fafafa` canvas, `#ffffff` cards, `#e4e4e7` borders, `#09090b` primary buttons/ink).
- **Do NOT run `bot.mjs` on Vercel** — keep it on a separate always-on worker sharing `DATABASE_URL`.
- **Always run `node --check`** on modified `.mjs`/`.js` files before committing & pushing to `main` (Vercel auto-deploys from `main`).
- **Keep `git pull --rebase origin main` in mind** — collaborators occasionally push to `main`.

---

## 5. Recent Update Log (Chronological)

- **`26c4904` (2026-12-21):** Added `?v=20261221b` cache-buster on `revcord.css` / `revcord.js` so browsers immediately load the fixed Light Mode instead of stale cached CSS.
- **`67d2db3` (2026-12-21):** Added Light Mode Interaction Lock (`!important` on `:hover`, `:active`, `:focus`, `:focus-visible`) to stop black-on-black invisible tap flashes.
- **`5562dcb` (2026-12-21):** Upgraded Light Mode v2 to crisp Vercel/Linear zinc & white palette.
- **`1d50439` (2026-12-21):** Initial complete `[data-theme="light"]` overrides across dashboard/sub-pages.
- **`45f9df0` (2026-12-21):** Redesigned `/market` into sharp minimal Linear/Stripe table UI.
- **`af4e022` (2026-12-21):** Perf pass — composite DB indexes (`idx_members_server_auth`, `idx_members_userid`, `idx_servers_owner_active`), `ETag`/`304` + CDN caching, single-query `/` stats, 60s LTC price cache, 20x parallel deauth scan, 20ms burst pull sleep.
- **`91e66a8` (2026-12-21):** Added real-time `Check Deauth Live` scanner (`POST /api/ui/check-deauth`).
- **`4220cf1` (2026-12-21):** Excluded deauthorized members strictly from pulls; redirected `Start Pulling` to dedicated `/dashboard/pull/:jobId` live console page.
- **`13eed01` (2026-12-21):** Added per-member streaming pull logs (`added/skip/max-100/deauth/fail`) + post-payment bot invite & live console on `/market/order/:id`.
- **`3cb5e20` (2026-12-21):** Added `DEMO_LISTING` fallback on `/market` & `/market/checkout/0`.
- **`49e6139` (2026-12-21):** Unified Obsidian & Mint styling across all sub-pages, tables, tabs, modals & auth.
- **`811f189` (2026-12-21):** Updated `Customize → Live Preview` to mirror real animated `/v/:server` card.
- **`49ff051` (2026-12-21):** Fixed stale Discord role sync (`no-store` + cache-buster + preserved selection + synced notify roles).
- **`e0c3196` (2026-12-21):** Added dedicated read-only `/dashboard/market/ledger` page with CSV export.
- **`da39a02` (2026-12-21):** Optimized multi-bot gateway (`bot.mjs`: batched parallel boot, 5-min auto-sync, dead token cleanup, CV2 `/verify-embed`).
- **`b0bec0e` & `3fefc3a` (2026-12-21):** Rebuilt Settings `Messages` tab (live Discord CV2 preview + placeholder chips) and simplified `Extra` tab into 3-step layout.
- **`e8496af` (2026-12-21):** Upgraded `/v/:server` captcha to animated Obsidian & Mint Turnstile widget.
- **`bd07c3e` (2026-12-21):** Fixed random logouts (30-day persistent cookie + sliding renewal) & removed Apple login.
- **`9d85306` & `4ecb78b` (2026-12-20/21):** Built on-chain Litecoin verifier (exact address, amount + 2% tolerance, 3 confirmations, anti-TXID-replay).
- **`7b44911` (2026-12-20):** Fixed empty chart crash, atomic double-credit/payout guards, hid deleted server listings.
- **`f275077` (2026-12-20):** Built full Member Marketplace (`Sell Members` 100+ min, LTC checkout, 13% fee, Admin weekly Friday payouts).
- **`8d35852`, `f0e726b`, `35267ae`, `80996c3` (2026-12-20):** Removed `Opt Out` button, switched verify panel to Discord CV2 webhook with bot profile, added smart `addUserToGuild` role fallback, centered orbital avatar, redesigned `/v/:server`.
- **`dba6c96`, `d74562b`, `c316c0a`, `9f6b78b` (2026-12-20):** Default `collect_email=1`, inline country/browser/nitro, strict `isAdminUser()`, OAuth `banned` fix, `rust-backend/` crate, `pg` SSL `verify-full`, real client IP extraction.
- **`96e5cd0`, `54cdbbc` (2026-12-20):** Obsidian & Mint redesign, Chart.js dashboard, layered animated landing hero with all original sections restored.
