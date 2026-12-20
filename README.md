# RevCord

**RevCord** is a self-hosted **Discord Community Shield & Member Recovery** platform with a dark dashboard, cross-server member pulling, 6-tab per-server settings (General, Customize, Security, Firewall, Messages, Extra), real email delivery (SMTP / Resend / Mailjet), REST API v1, TOTP 2FA, and a Discord.js `/pull` recovery bot.

---

## Hosting Architecture (GitHub + Node/Docker Host)

GitHub Pages only serves static frontend files and cannot run Node.js servers, SQLite (`node:sqlite`), OAuth2 secrets, SMTP email sending, or Discord Bot WebSockets.

To host online from GitHub:
1. Push `RestoreCord-main/` to a GitHub repository (`main` branch).
2. Connect that GitHub repo to a runtime host:
   - **Render (Blueprint)**: Uses [`render.yaml`](render.yaml) + [`Dockerfile`](Dockerfile) with `/health` check and a persistent `/app/data` disk for SQLite.
   - **Railway / Koyeb / Fly.io / VPS Docker**: Auto-builds from [`Dockerfile`](Dockerfile) on `PORT` (`8000` default) and resolves `https://...` host URLs automatically from `x-forwarded-proto` / `x-forwarded-host` when `APP_URL` is omitted.
3. Add your live callback URL `https://your-domain.com/auth/` in **Discord Developer Portal -> OAuth2 -> Redirects**.
4. Configure optional SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) or `RESEND_API_KEY` either in environment variables or right inside **Dashboard -> Settings -> Email Delivery**.

---

## Local Quick Start (Node.js 24+)

```bash
npm install
npm start
```

Open `http://127.0.0.1:8000/` in your browser. The **first registered account** automatically receives **Admin** privileges.

## License
CC0 1.0 Universal. See [LICENSE](LICENSE).
