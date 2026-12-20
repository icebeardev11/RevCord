import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ENV_PATH = path.join(ROOT_DIR, '.env');

let cachedMtime = -1;
let cachedEnv = {};

export function loadEnv() {
  try {
    if (!fs.existsSync(ENV_PATH)) {
      cachedEnv = {};
      cachedMtime = -1;
      return cachedEnv;
    }
    const stat = fs.statSync(ENV_PATH);
    if (stat.mtimeMs === cachedMtime) {
      return cachedEnv;
    }
    const raw = fs.readFileSync(ENV_PATH, 'utf8');
    const parsed = {};
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx <= 0) continue;
      const key = trimmed.slice(0, idx).trim();
      let val = trimmed.slice(idx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key) parsed[key] = val;
    }
    cachedEnv = parsed;
    cachedMtime = stat.mtimeMs;
  } catch {
    // Keep last known values if file is momentarily locked
  }
  return cachedEnv;
}

export function envGet(key, fallback = '') {
  if (process.env[key] !== undefined && process.env[key] !== '') {
    return process.env[key];
  }
  const fileEnv = loadEnv();
  if (Object.prototype.hasOwnProperty.call(fileEnv, key) && fileEnv[key] !== '') {
    return fileEnv[key];
  }
  return fallback;
}

export function envBool(key, fallback = false) {
  const val = envGet(key, '');
  if (!val) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(val.trim().toLowerCase());
}

export function getRootDir() {
  return ROOT_DIR;
}

export function getDatabaseUrl() {
  return (
    envGet('DATABASE_URL_POOLED', '') ||
    envGet('DATABASE_URL', '') ||
    envGet('POSTGRES_URL', '')
  );
}

export function getConfig() {
  const host = envGet('HOST', '127.0.0.1');
  const port = Number(envGet('PORT', '8000')) || 8000;
  let basePath = '/' + envGet('APP_BASE_PATH', '').replace(/^\/+|\/+$/g, '');
  if (basePath === '/') basePath = '';

  const railwayDomain = envGet('RAILWAY_PUBLIC_DOMAIN', '');
  const vercelDomain = envGet('VERCEL_PROJECT_PRODUCTION_URL', '') || envGet('VERCEL_URL', '');
  const fallbackHost = host === '0.0.0.0' ? '127.0.0.1' : host;
  const hostedDefault = railwayDomain
    ? `https://${railwayDomain}${basePath}`
    : vercelDomain
      ? `https://${vercelDomain.replace(/^https?:\/\//i, '')}${basePath}`
      : `http://${fallbackHost}:${port}${basePath}`;
  const defaultUrl = envGet('RENDER_EXTERNAL_URL', hostedDefault);
  const explicitAppUrl = envGet('APP_URL', '') || envGet('RENDER_EXTERNAL_URL', '') || railwayDomain;
  const appUrl = envGet('APP_URL', defaultUrl).replace(/\/+$/, '');
  const clientId = envGet('DISCORD_CLIENT_ID', '');
  const defaultInvite = clientId
    ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(clientId)}&permissions=268435457&scope=bot%20applications.commands`
    : '';

  return {
    appName: envGet('APP_NAME', 'RevCord'),
    appUrl,
    appUrlExplicit: Boolean(explicitAppUrl),
    host,
    port,
    basePath,
    sqlitePath: path.resolve(ROOT_DIR, envGet('SQLITE_PATH', 'data/revcord.db')),
    sessionSecret: envGet('SESSION_SECRET', 'revcord-fallback-change-in-env'),
    clientId,
    clientSecret: envGet('DISCORD_CLIENT_SECRET', ''),
    googleClientId: envGet('GOOGLE_CLIENT_ID', ''),
    googleClientSecret: envGet('GOOGLE_CLIENT_SECRET', ''),
    appleClientId: envGet('APPLE_CLIENT_ID', ''),
    appleTeamId: envGet('APPLE_TEAM_ID', ''),
    appleKeyId: envGet('APPLE_KEY_ID', ''),
    applePrivateKey: envGet('APPLE_PRIVATE_KEY', ''),
    botToken: envGet('DISCORD_BOT_TOKEN', ''),
    redirectUri: `${appUrl}/auth/`,
    verifyUri: `${appUrl}/verify/`,
    discordInvite: envGet('DISCORD_INVITE_URL', defaultInvite),
    discordSupport: envGet('DISCORD_SUPPORT_URL', ''),
    telegramUrl: envGet('TELEGRAM_URL', ''),
    ownerDiscordId: envGet('OWNER_DISCORD_ID', ''),
    proxycheckKey: envGet('PROXYCHECK_API_KEY', ''),
    useCloudflare: envBool('USE_CLOUDFLARE', false),
    authLogWebhook: envGet('AUTH_LOG_WEBHOOK', ''),
    adminLogWebhook: envGet('ADMIN_LOG_WEBHOOK', ''),
    recaptchaSiteKey: envGet('RECAPTCHA_SITE_KEY', ''),
    recaptchaSecretKey: envGet('RECAPTCHA_SECRET_KEY', ''),
    smtpHost: envGet('SMTP_HOST', ''),
    smtpPort: Number(envGet('SMTP_PORT', '587')) || 587,
    smtpSecure: envBool('SMTP_SECURE', false),
    smtpUser: envGet('SMTP_USER', ''),
    smtpPass: envGet('SMTP_PASS', ''),
    resendApiKey: envGet('RESEND_API_KEY', ''),
    mailjetPublicKey: envGet('MAILJET_PUBLIC_KEY', ''),
    mailjetPrivateKey: envGet('MAILJET_PRIVATE_KEY', ''),
    mailFromEmail: envGet('MAIL_FROM_EMAIL', 'noreply@revcord.local'),
    mailFromName: envGet('MAIL_FROM_NAME', envGet('APP_NAME', 'RevCord')),
    emojis: {
      shield: envGet('EMOJI_SHIELD', '🛡️'),
      bolt: envGet('EMOJI_BOLT', '⚡'),
      check: envGet('EMOJI_CHECK', '✅'),
      warn: envGet('EMOJI_WARN', '🚨'),
      bot: envGet('EMOJI_BOT', '🤖'),
      users: envGet('EMOJI_USERS', '👥'),
      lock: envGet('EMOJI_LOCK', '🔒'),
      mail: envGet('EMOJI_MAIL', '📧'),
      globe: envGet('EMOJI_GLOBE', '🌐'),
      sparkle: envGet('EMOJI_SPARKLE', '✨'),
    },
  };
}
