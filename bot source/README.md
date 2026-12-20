# RevCord Discord Bot

C# (.NET 6.0) Discord bot built with Discord.Net.Labs and Entity Framework Core (MySQL).

## Slash Commands
- `/pull` — Restores all backed-up verified members into the server (requires Server Owner or Administrator).
- `/status` — Displays backed-up member count, role config, anti-VPN status, and verification link.
- `/shutdown` — Gracefully stops the bot (requires `OWNER_DISCORD_ID` in `.env`).

## Configuration
All credentials are loaded from the root `.env` file (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, `APP_URL`, `OWNER_DISCORD_ID`).
