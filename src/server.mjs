import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { waitUntil } from '@vercel/functions';
import { getConfig, getRootDir } from './env.mjs';
import { getDb, addAuditLog } from './db.mjs';
import { createSecret, verifyTotpCode, getQrCodeUrl, getOtpAuthUri } from './totp.mjs';
import {
  isAdminUser,
  esc,
  sanitize,
  hashPassword,
  verifyPassword,
  isValidHttpUrl,
  isValidIp,
  getClientIp,
  ensureCsrf,
  csrfField,
  verifyCsrf,
  verifyRecaptcha,
  sendWebhook,
  logError,
} from './security.mjs';
import {
  appPath,
  renderLandingPage,
  renderTermsPage,
  renderMessagePage,
  renderLoginPage,
  renderRegisterPage,
  renderForgotPage,
  renderResetPasswordPage,
  renderVerifyPage,
  renderAppShell,
} from './views.mjs';
import {
  saveEmailSettings,
  getPublicEmailStatus,
  sendPasswordResetEmail,
  sendWelcomeEmail,
  sendSecurityAlertEmail,
  sendTestEmail,
  sendTeamInviteEmail,
  sendMagicLoginEmail,
} from './mailer.mjs';
import {
  getEffectiveAuthProviders,
  getPublicAuthProvidersStatus,
  saveAuthProvidersSettings,
  issueOAuthState,
  consumeOAuthState,
  exchangeGoogleCode,
  exchangeAppleCode,
  findOrCreateOAuthUser,
} from './oauth-providers.mjs';
import { renderPullCalculatorPage } from './landing-views.mjs';
import {
  ADMIN_LTC_ADDRESS,
  PLATFORM_FEE_RATE,
  MIN_SELL_MEMBERS,
  DEMO_LISTING,
  isValidLtcAddress,
  renderSellerMarketView,
  renderMarketLedgerView,
  renderPublicMarketPage,
  renderMarketCheckoutPage,
  renderMarketOrderStatusPage,
  renderAdminMarketSection,
} from './marketplace.mjs';
import { fetchLtcPriceUsd, verifyLtcTransaction, MIN_CONFIRMATIONS } from './ltc-verify.mjs';
import {
  getAccessibleServersForUser,
  hasServerPerm,
  createBackupSnapshot,
  renderTeamsView,
} from './teams.mjs';
import {
  renderDashboardView,
  renderPullJobPageView,
  renderMembersView,
  renderServersView,
  renderBotsView,
  renderSettingsView,
  renderBackupsView,
  renderLogsView,
  renderBlacklistView,
  renderDevelopersView,
} from './dashboard-views.mjs';
import {
  renderCreateBotWizard,
  renderCreateServerWizard,
  renderLeaveBotGuildsView,
} from './wizard-views.mjs';
import { renderServerSettingsView } from './server-settings-view.mjs';
import {
  resolveServerBotConfig,
  validateBotCredentials,
  checkBotInGuild,
  fetchBotGuilds,
  leaveBotGuild,
  fetchGuildRoles,
  fetchGuildChannels,
  sendChannelMessage,
  sendWebhookMessage,
  fetchBotProfile,
  createChannelWebhook,
  addUserToGuild,
  pullServerMembers,
  checkServerDeauthLive,
  lookupIpCountry,
} from './discord-api.mjs';
import { syncBotsGateway } from './bot.mjs';

const WEB_ASSETS_ROOT = path.join(getRootDir(), 'website source');
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days persistent session
const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60;

function runBackground(promise) {
  const safe = Promise.resolve(promise).catch(() => {});
  if (process.env.VERCEL) {
    try {
      waitUntil(safe);
    } catch {
      // Ignore if outside Vercel request context
    }
  }
  return safe;
}

async function pruneOldPullJobs(db) {
  const cutoff = Date.now() - 30 * 60 * 1000;
  try {
    await db.run('DELETE FROM pull_jobs WHERE updated_at < ?', cutoff);
  } catch {
    // Non-fatal cleanup failure
  }
}

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
};

function signSid(sid, secret) {
  return crypto.createHmac('sha256', secret).update(sid).digest('hex');
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function parseCompactBrowser(req) {
  const rawUa = String(req.headers['user-agent'] || '');
  const lang = String(req.headers['accept-language'] || '').split(',')[0] || '';
  const platformHdr = String(req.headers['sec-ch-ua-platform'] || '').replace(/["']/g, '');
  let browser = 'Browser';
  if (/Edg\/(\d+)/i.test(rawUa)) browser = 'Edge ' + rawUa.match(/Edg\/(\d+)/i)[1];
  else if (/OPR\/(\d+)/i.test(rawUa)) browser = 'Opera ' + rawUa.match(/OPR\/(\d+)/i)[1];
  else if (/Chrome\/(\d+)/i.test(rawUa)) browser = 'Chrome ' + rawUa.match(/Chrome\/(\d+)/i)[1];
  else if (/Firefox\/(\d+)/i.test(rawUa)) browser = 'Firefox ' + rawUa.match(/Firefox\/(\d+)/i)[1];
  else if (/Safari\/(\d+)/i.test(rawUa)) browser = 'Safari';
  let os = platformHdr || 'Unknown OS';
  if (!platformHdr) {
    if (/Windows/i.test(rawUa)) os = 'Windows';
    else if (/iPhone|iPad|iOS/i.test(rawUa)) os = 'iOS';
    else if (/Android/i.test(rawUa)) os = 'Android';
    else if (/Mac OS/i.test(rawUa)) os = 'macOS';
    else if (/Linux/i.test(rawUa)) os = 'Linux';
  }
  const uaLabel = `${browser} • ${os}`.slice(0, 80);
  const deviceHash = crypto.createHash('sha256').update(`${rawUa}|${lang}|${platformHdr}`).digest('hex').slice(0, 32);
  return { uaLabel, deviceHash };
}

function parseNitroTier(premiumType) {
  const n = Number(premiumType || 0);
  if (n === 1) return 'Nitro Classic';
  if (n === 2) return 'Nitro';
  if (n === 3) return 'Nitro Basic';
  return 'None';
}

function timingSafeStringMatch(a, b) {
  const ha = crypto.createHash('sha256').update(String(a || '')).digest();
  const hb = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function buildSessionCookie(value, cfg, clear = false) {
  const secure = String(cfg?.appUrl || '').startsWith('https://') ? '; Secure' : '';
  if (clear) {
    return `rc_sid=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax${secure}`;
  }
  const expires = new Date(Date.now() + SESSION_TTL_MS).toUTCString();
  return `rc_sid=${encodeURIComponent(value)}; Path=/; Max-Age=${SESSION_MAX_AGE_SEC}; Expires=${expires}; HttpOnly; SameSite=Lax${secure}`;
}

async function saveSession(sid, data) {
  const db = await getDb();
  await db.run('UPDATE sessions SET data = ?, expires_at = ? WHERE sid = ?', JSON.stringify(data), Date.now() + SESSION_TTL_MS, sid);
}

async function loadOrCreateSession(req, res, cfg) {
  const db = await getDb();
  const cookies = parseCookies(req);
  const rawCookie = cookies.rc_sid || '';
  const dot = rawCookie.indexOf('.');
  let sid = null;
  let data = null;

  if (dot > 0) {
    const candSid = rawCookie.slice(0, dot);
    const sig = rawCookie.slice(dot + 1);
    const expected = signSid(candSid, cfg.sessionSecret);
    if (sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      const row = await db.get('SELECT data, expires_at FROM sessions WHERE sid = ?', candSid);
      if (row && Number(row.expires_at) > Date.now()) {
        try {
          data = JSON.parse(row.data);
          sid = candSid;
          // Sliding session renewal when less than 15 days remain
          if (Number(row.expires_at) - Date.now() < 15 * 24 * 60 * 60 * 1000) {
            await db.run('UPDATE sessions SET expires_at = ? WHERE sid = ?', Date.now() + SESSION_TTL_MS, sid);
            const signed = `${sid}.${signSid(sid, cfg.sessionSecret)}`;
            res.setHeader('Set-Cookie', buildSessionCookie(signed, cfg));
          }
        } catch {
          data = null;
        }
      }
    }
  }

  if (!sid || !data) {
    sid = crypto.randomBytes(24).toString('hex');
    data = { flashes: [] };
    ensureCsrf(data);
    await db.run('INSERT INTO sessions (sid, data, expires_at) VALUES (?, ?, ?)', sid, JSON.stringify(data), Date.now() + SESSION_TTL_MS);
    const signed = `${sid}.${signSid(sid, cfg.sessionSecret)}`;
    res.setHeader('Set-Cookie', buildSessionCookie(signed, cfg));
  } else if (!data.csrfToken) {
    ensureCsrf(data);
    await saveSession(sid, data);
  }
  return { sid, data };
}

async function rotateSession(oldSid, res, cfg, initialData = {}) {
  const db = await getDb();
  await db.run('DELETE FROM sessions WHERE sid = ?', oldSid);
  const newSid = crypto.randomBytes(24).toString('hex');
  const data = { flashes: [], ...initialData };
  ensureCsrf(data);
  await db.run('INSERT INTO sessions (sid, data, expires_at) VALUES (?, ?, ?)', newSid, JSON.stringify(data), Date.now() + SESSION_TTL_MS);
  const signed = `${newSid}.${signSid(newSid, cfg.sessionSecret)}`;
  res.setHeader('Set-Cookie', buildSessionCookie(signed, cfg));
  return { sid: newSid, data };
}

async function destroySession(sid, res, cfg) {
  const db = await getDb();
  await db.run('DELETE FROM sessions WHERE sid = ?', sid);
  res.setHeader('Set-Cookie', buildSessionCookie('', cfg, true));
}

function flash(sess, type, msg) {
  if (!Array.isArray(sess.flashes)) sess.flashes = [];
  sess.flashes.push({ type, msg });
}

function takeFlashes(sess) {
  const items = Array.isArray(sess.flashes) ? [...sess.flashes] : [];
  sess.flashes = [];
  return items;
}

function readRawBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total <= 2 * 1024 * 1024) chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

async function readFormBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const raw = typeof req.body === 'string'
    ? req.body
    : Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : await readRawBody(req);
  return Object.fromEntries(new URLSearchParams(raw));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const raw = typeof req.body === 'string'
    ? req.body
    : Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : await readRawBody(req);
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

function sendHtml(res, html, status = 200) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

function sendJson(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function redirect(res, target) {
  res.writeHead(302, { Location: target });
  res.end();
}

async function getAuthenticatedUser(sess) {
  if (!sess?.username) return null;
  const db = await getDb();
  const user = await db.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', sess.username);
  if (!user || user.banned !== null) {
    sess.username = null;
    return null;
  }
  return user;
}

async function getUserServers(username) {
  const db = await getDb();
  return db.all('SELECT * FROM servers WHERE owner = ? ORDER BY id ASC', username);
}

async function buildChartSeries(db, guildIds, days) {
  const now = new Date();
  const cutoff = new Date(now.getTime() - (days - 1) * 86400000);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  if (guildIds.length === 0) {
    const out = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      out.push({ label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), count: 0 });
    }
    return { series: out, total: 0, delta: 0 };
  }

  const placeholders = guildIds.map(() => '?').join(',');
  const baseRow = await db.get(
    `SELECT COUNT(*) AS cnt FROM members WHERE server IN (${placeholders}) AND substr(verified_at, 1, 10) < ?`,
    ...guildIds,
    cutoffStr
  );
  const dayRows = await db.all(
    `SELECT substr(verified_at, 1, 10) AS day, COUNT(*) AS cnt
     FROM members WHERE server IN (${placeholders}) AND substr(verified_at, 1, 10) >= ?
     GROUP BY day`,
    ...guildIds,
    cutoffStr
  );

  const byDay = new Map(dayRows.map((r) => [r.day, Number(r.cnt)]));
  let running = Number(baseRow?.cnt || 0);
  let delta = 0;
  const series = [];

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const added = byDay.get(iso) || 0;
    running += added;
    delta += added;
    series.push({ label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), count: running });
  }

  return { series, total: running, delta };
}

async function authenticateApiKey(req, db) {
  const hdr = String(req.headers.authorization || '');
  if (!hdr.toLowerCase().startsWith('bearer ')) return null;
  const token = hdr.slice(7).trim();
  if (!token) return null;
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const keyRow = await db.get('SELECT * FROM api_keys WHERE key_hash = ?', hash);
  if (!keyRow) return null;
  await db.run("UPDATE api_keys SET last_used_at = datetime('now') WHERE id = ?", keyRow.id);
  const user = await db.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?) AND banned IS NULL', keyRow.owner);
  return user || null;
}

export async function handleWebRequest(req, res) {
  const cfg = getConfig();

  if (!cfg.appUrlExplicit) {
    const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const fwdHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    if (fwdHost) {
      const proto = fwdProto === 'https' || fwdProto === 'http' ? fwdProto : 'http';
      cfg.appUrl = `${proto}://${fwdHost}${cfg.basePath}`.replace(/\/+$/, '');
      cfg.redirectUri = `${cfg.appUrl}/auth/`;
      cfg.verifyUri = `${cfg.appUrl}/verify/`;
    }
  }

  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || `${cfg.host}:${cfg.port}`}`);
    let pathname = urlObj.pathname;
    if (cfg.basePath && pathname.startsWith(cfg.basePath)) {
      pathname = pathname.slice(cfg.basePath.length) || '/';
    }

    // Static assets (no DB required) — ETag + 304 + CDN cache
    if (pathname.startsWith('/styles/') || pathname.startsWith('/assets/')) {
      const rel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      const fullPath = path.join(WEB_ASSETS_ROOT, rel);
      if (fullPath.startsWith(WEB_ASSETS_ROOT) && fs.existsSync(fullPath)) {
        const stat = fs.statSync(fullPath);
        if (stat.isFile()) {
          const ext = path.extname(fullPath).toLowerCase();
          const etag = `"${Math.floor(stat.mtimeMs).toString(36)}-${stat.size.toString(36)}"`;
          if (req.headers['if-none-match'] === etag) {
            res.writeHead(304, { ETag: etag, 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' });
            res.end();
            return;
          }
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
            'X-Content-Type-Options': 'nosniff',
            ETag: etag,
          });
          fs.createReadStream(fullPath).pipe(res);
          return;
        }
      }
      res.writeHead(404);
      res.end('Not Found');
      return;
    }

    // Lightweight cloud health check (no session allocation)
    if (pathname === '/health' || pathname === '/healthz') {
      try {
        const db = await getDb();
        await db.get('SELECT 1');
        return sendJson(res, { ok: true, service: cfg.appName, db: db.isPg ? 'postgres' : 'sqlite', uptime: Math.round(process.uptime()) });
      } catch (dbErr) {
        return sendJson(res, { ok: false, service: cfg.appName, db: 'unavailable', error: dbErr?.message || String(dbErr) }, 503);
      }
    }

    const db = await getDb();

    // External REST API v1 (Bearer token)
    if (pathname.startsWith('/api/v1/')) {
      const apiUser = await authenticateApiKey(req, db);
      if (!apiUser) return sendJson(res, { ok: false, error: 'Unauthorized: invalid Bearer API key' }, 401);

      if (pathname === '/api/v1/servers' && req.method === 'GET') {
        const srvs = await db.all('SELECT id, name, guildid, roleid, vpncheck, category, created_at FROM servers WHERE owner = ? AND deleted_at IS NULL', apiUser.username);
        return sendJson(res, { ok: true, servers: srvs });
      }
      if (pathname === '/api/v1/members' && req.method === 'GET') {
        const srvId = urlObj.searchParams.get('server_id');
        const srv = srvId
          ? await db.get('SELECT * FROM servers WHERE id = ? AND owner = ? AND deleted_at IS NULL', Number(srvId), apiUser.username)
          : await db.get('SELECT * FROM servers WHERE owner = ? AND deleted_at IS NULL LIMIT 1', apiUser.username);
        if (!srv) return sendJson(res, { ok: false, error: 'Server not found' }, 404);
        const list = srv.guildid
          ? await db.all('SELECT userid, discord_username, ip, country, authorized, verified_at FROM members WHERE server = ?', String(srv.guildid))
          : [];
        return sendJson(res, { ok: true, server: srv.name, members: list });
      }
      const pullMatch = pathname.match(/^\/api\/v1\/servers\/(\d+)\/pull$/);
      if (pullMatch && req.method === 'POST') {
        const srv = await db.get('SELECT * FROM servers WHERE id = ? AND owner = ? AND deleted_at IS NULL', Number(pullMatch[1]), apiUser.username);
        if (!srv) return sendJson(res, { ok: false, error: 'Server not found' }, 404);
        const body = await readJsonBody(req);
        const roleIds = Array.isArray(body.role_ids)
          ? body.role_ids.map((id) => String(id).trim()).filter(Boolean)
          : (body.role_id ? [String(body.role_id).trim()] : undefined);
        const result = await pullServerMembers(cfg, db, srv, {
          targetGuildId: body.target_guild_id ? String(body.target_guild_id).trim() : srv.guildid,
          roleIds,
          limit: body.limit !== undefined && body.limit !== '' && body.limit !== null ? Number(body.limit) : null,
          delaySeconds: body.delay_seconds !== undefined ? Number(body.delay_seconds) : 0,
          preventDuplicates: Boolean(body.prevent_duplicates),
        });
        return sendJson(res, result, result.ok ? 200 : 400);
      }
      if (pathname === '/api/v1/blacklist' && req.method === 'GET') {
        const list = await db.all('SELECT b.* FROM blacklist b JOIN servers s ON b.server = s.guildid WHERE s.owner = ?', apiUser.username);
        return sendJson(res, { ok: true, blacklist: list });
      }
      if (pathname === '/api/v1/blacklist' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const srv = await db.get('SELECT guildid FROM servers WHERE owner = ? AND guildid = ? AND deleted_at IS NULL', apiUser.username, String(body.guildid || ''));
        if (!srv) return sendJson(res, { ok: false, error: 'Owned server with that guildid not found' }, 404);
        const ins = await db.run(
          'INSERT INTO blacklist ("user", ip, server, reason) VALUES (?, ?, ?, ?)',
          String(body.user || '0'),
          String(body.ip || '0.0.0.0'),
          String(srv.guildid),
          String(body.reason || 'API ban')
        );
        return sendJson(res, { ok: true, id: Number(ins.lastInsertRowid) }, 201);
      }
      const delMatch = pathname.match(/^\/api\/v1\/blacklist\/(\d+)$/);
      if (delMatch && req.method === 'DELETE') {
        const row = await db.get(
          'SELECT b.id FROM blacklist b JOIN servers s ON b.server = s.guildid WHERE b.id = ? AND s.owner = ?',
          Number(delMatch[1]),
          apiUser.username
        );
        if (!row) return sendJson(res, { ok: false, error: 'Blacklist entry not found' }, 404);
        await db.run('DELETE FROM blacklist WHERE id = ?', row.id);
        return sendJson(res, { ok: true });
      }
      return sendJson(res, { ok: false, error: 'Unknown API v1 endpoint' }, 404);
    }

    const sessionWrap = await loadOrCreateSession(req, res, cfg);
    const { sid, data: sess } = sessionWrap;
    const currentUser = await getAuthenticatedUser(sess);

    // Session-authenticated UI AJAX APIs
    if (pathname === '/api/ui/theme' && req.method === 'POST') {
      if (!currentUser) return sendJson(res, { ok: false }, 401);
      const body = await readJsonBody(req);
      const dm = body.darkmode === 1 ? 1 : 0;
      await db.run('UPDATE users SET darkmode = ? WHERE id = ?', dm, currentUser.id);
      return sendJson(res, { ok: true, darkmode: dm });
    }

    if (pathname === '/api/ui/bot-guilds' && req.method === 'GET') {
      if (!currentUser) return sendJson(res, { ok: false, guilds: [], error: 'Unauthorized' }, 401);
      const serverIdParam = urlObj.searchParams.get('server_id');
      const botIdParam = urlObj.searchParams.get('bot_id');
      let botCfg = null;
      let defaultGuildId = '';
      if (serverIdParam) {
        const access = await getAccessibleServersForUser(db, currentUser.username);
        const srv = access.allServers.find((s) => Number(s.id) === Number(serverIdParam) && !s.deleted_at);
        if (!srv) return sendJson(res, { ok: false, guilds: [], error: 'Server not found' }, 404);
        botCfg = await resolveServerBotConfig(db, cfg, srv);
        defaultGuildId = String(srv.guildid || '');
      } else if (botIdParam) {
        const b = await db.get('SELECT * FROM bots WHERE id = ? AND owner = ?', Number(botIdParam), currentUser.username);
        if (!b) return sendJson(res, { ok: false, guilds: [], error: 'Bot not found' }, 404);
        botCfg = { clientId: b.client_id, botToken: b.bot_token };
      } else {
        botCfg = { clientId: cfg.clientId, botToken: cfg.botToken };
      }
      const inviteUrl = botCfg?.clientId
        ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(botCfg.clientId)}&permissions=268435457&scope=bot`
        : '';
      if (!botCfg?.botToken) {
        return sendJson(res, { ok: false, guilds: [], inviteUrl, defaultGuildId, error: 'Missing Discord Bot Token for this server.' }, 400);
      }
      const gRes = await fetchBotGuilds(botCfg.botToken);
      return sendJson(res, {
        ok: Boolean(gRes.ok),
        guilds: gRes.guilds || [],
        inviteUrl,
        defaultGuildId,
        error: gRes.error || null,
      }, gRes.ok ? 200 : 400);
    }

    if (pathname === '/api/ui/pull' && req.method === 'POST') {
      if (!currentUser) return sendJson(res, { ok: false, error: 'Unauthorized' }, 401);
      const body = await readJsonBody(req);
      const access = await getAccessibleServersForUser(db, currentUser.username);
      const srv = access.allServers.find((s) => Number(s.id) === Number(body.server_id) && !s.deleted_at);
      if (!srv) return sendJson(res, { ok: false, error: 'Server not found' }, 404);
      if (!hasServerPerm(srv, 'can_pull')) {
        return sendJson(res, { ok: false, error: 'Permission denied: your team role does not allow pulling members.' }, 403);
      }

      const targetGuildId = String(body.target_guild_id || srv.guildid || '').trim();
      if (!/^\d{17,20}$/.test(targetGuildId)) {
        return sendJson(res, { ok: false, error: 'Please select a valid destination Discord server.' }, 400);
      }

      const botCfg = await resolveServerBotConfig(db, cfg, srv);
      if (!botCfg.botToken || !botCfg.clientId || !botCfg.clientSecret) {
        return sendJson(res, { ok: false, error: 'Missing Discord Bot Token, Client ID, or Client Secret.' }, 400);
      }

      const rawLimit = body.limit !== undefined && body.limit !== '' && body.limit !== null ? Math.floor(Number(body.limit)) : null;
      const limit = rawLimit && rawLimit > 0 ? rawLimit : null;
      const delaySeconds = body.delay_seconds !== undefined ? Math.max(0, Math.min(60, Number(body.delay_seconds) || 0)) : 0;
      const preventDuplicates = Boolean(body.prevent_duplicates);
      const roleIds = Array.isArray(body.role_ids)
        ? body.role_ids.map((id) => String(id).trim()).filter(Boolean)
        : [];

      const pullableRow = await db.get('SELECT COUNT(*) AS c FROM members WHERE server = ? AND authorized = 1', String(srv.guildid));
      const availableCount = Number(pullableRow?.c || 0);
      if (availableCount === 0) {
        return sendJson(res, { ok: false, error: 'No pullable verified members found for this server.' }, 400);
      }
      const expectedTotal = limit ? Math.min(availableCount, limit) : availableCount;

      await pruneOldPullJobs(db);
      const jobId = crypto.randomBytes(12).toString('hex');
      await db.run(
        `INSERT INTO pull_jobs (id, owner, server_id, processed, restored, skipped, deauthorized, total, done, aborted, ok, error, last_error, updated_at)
         VALUES (?, ?, ?, 0, 0, 0, 0, ?, 0, 0, 1, NULL, NULL, ?)`,
        jobId,
        currentUser.username,
        srv.id,
        expectedTotal,
        Date.now()
      );

      runBackground(
        pullServerMembers(cfg, db, srv, {
          targetGuildId,
          roleIds,
          limit,
          delaySeconds,
          preventDuplicates,
          shouldAbort: async () => {
            const r = await db.get('SELECT aborted FROM pull_jobs WHERE id = ?', jobId);
            return Boolean(r?.aborted);
          },
          onProgress: async (p) => {
            await db.run(
              'UPDATE pull_jobs SET processed = ?, restored = ?, skipped = ?, deauthorized = ?, failed = ?, max_guilds = ?, log_json = ?, total = ?, done = ?, updated_at = ? WHERE id = ?',
              p.processed,
              p.restored,
              p.skipped,
              p.deauthorized,
              Number(p.failed || 0),
              Number(p.maxGuilds || 0),
              JSON.stringify(Array.isArray(p.logs) ? p.logs : []),
              p.total,
              p.done ? 1 : 0,
              Date.now(),
              jobId
            );
          },
        }).then(async (result) => {
          await db.run(
            'UPDATE pull_jobs SET ok = ?, restored = COALESCE(?, restored), skipped = COALESCE(?, skipped), deauthorized = COALESCE(?, deauthorized), failed = COALESCE(?, failed), max_guilds = COALESCE(?, max_guilds), log_json = COALESCE(?, log_json), total = COALESCE(?, total), error = ?, last_error = ?, done = 1, updated_at = ? WHERE id = ?',
            result.ok ? 1 : 0,
            result.restored ?? null,
            result.skipped ?? null,
            result.deauthorized ?? null,
            result.failed ?? null,
            result.maxGuilds ?? null,
            Array.isArray(result.logs) ? JSON.stringify(result.logs) : null,
            result.total ?? null,
            result.error || null,
            result.lastError || null,
            Date.now(),
            jobId
          );
        }).catch(async (err) => {
          await db.run(
            'UPDATE pull_jobs SET ok = 0, error = ?, done = 1, updated_at = ? WHERE id = ?',
            err?.message || 'Unexpected pull failure',
            Date.now(),
            jobId
          );
        })
      );

      return sendJson(res, { ok: true, job_id: jobId, total: expectedTotal });
    }

    if (pathname === '/api/ui/pull-status' && req.method === 'GET') {
      if (!currentUser) return sendJson(res, { ok: false, error: 'Unauthorized' }, 401);
      const jobId = String(urlObj.searchParams.get('job_id') || '');
      const job = await db.get('SELECT * FROM pull_jobs WHERE id = ?', jobId);
      if (!job || job.owner !== currentUser.username) {
        return sendJson(res, { ok: false, error: 'Pull job not found' }, 404);
      }
      let parsedLogs = [];
      try {
        parsedLogs = JSON.parse(job.log_json || '[]');
      } catch {
        parsedLogs = [];
      }
      res.setHeader('Cache-Control', 'no-store');
      return sendJson(res, {
        ok: Boolean(job.ok),
        job_id: job.id,
        processed: job.processed,
        restored: job.restored,
        skipped: job.skipped,
        deauthorized: job.deauthorized,
        failed: Number(job.failed || 0),
        max_guilds: Number(job.max_guilds || 0),
        logs: parsedLogs,
        total: job.total,
        done: Boolean(job.done),
        aborted: Boolean(job.aborted),
        error: job.error || job.last_error || null,
      });
    }

    if (pathname === '/api/ui/pull-cancel' && req.method === 'POST') {
      if (!currentUser) return sendJson(res, { ok: false, error: 'Unauthorized' }, 401);
      const body = await readJsonBody(req);
      const jobId = String(body.job_id || '');
      const job = await db.get('SELECT owner FROM pull_jobs WHERE id = ?', jobId);
      if (!job || job.owner !== currentUser.username) {
        return sendJson(res, { ok: false, error: 'Pull job not found' }, 404);
      }
      await db.run('UPDATE pull_jobs SET aborted = 1, updated_at = ? WHERE id = ?', Date.now(), jobId);
      return sendJson(res, { ok: true });
    }

    if (pathname === '/api/ui/check-deauth' && req.method === 'POST') {
      if (!currentUser) return sendJson(res, { ok: false, error: 'Unauthorized' }, 401);
      const body = await readJsonBody(req);
      const serverId = Number(body.server_id || 0);
      const access = await getAccessibleServersForUser(db, currentUser.username);
      const srv = access.allServers.find((s) => Number(s.id) === serverId && !s.deleted_at);
      if (!srv) return sendJson(res, { ok: false, error: 'Server not found' }, 404);
      const result = await checkServerDeauthLive(cfg, db, srv, 200);
      res.setHeader('Cache-Control', 'no-store');
      return sendJson(res, result, result.ok ? 200 : 400);
    }

    if (pathname === '/api/ui/guild-roles' && req.method === 'GET') {
      if (!currentUser) return sendJson(res, { ok: false, roles: [], error: 'Unauthorized' }, 401);
      const serverIdParam = urlObj.searchParams.get('server_id');
      const botIdParam = urlObj.searchParams.get('bot_id');
      const guildIdParam = String(urlObj.searchParams.get('guild_id') || '').trim();
      if (!guildIdParam) return sendJson(res, { ok: false, roles: [], error: 'Guild ID is required' }, 400);
      let token = cfg.botToken;
      if (serverIdParam) {
        const access = await getAccessibleServersForUser(db, currentUser.username);
        const srv = access.allServers.find((s) => Number(s.id) === Number(serverIdParam) && !s.deleted_at);
        if (srv) {
          const resolved = await resolveServerBotConfig(db, cfg, srv);
          if (resolved?.botToken) token = resolved.botToken;
        }
      } else if (botIdParam) {
        const b = await db.get('SELECT bot_token FROM bots WHERE id = ? AND owner = ?', Number(botIdParam), currentUser.username);
        if (b?.bot_token) token = b.bot_token;
      }
      const rolesRes = await fetchGuildRoles(token, guildIdParam);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      return sendJson(res, rolesRes, rolesRes.ok ? 200 : 400);
    }

    // Public pages
    if (pathname === '/') {
      const row = await db.get(`
        SELECT
          (SELECT COUNT(*) FROM servers WHERE deleted_at IS NULL) AS servers,
          (SELECT COUNT(*) FROM users) AS users,
          (SELECT COUNT(*) FROM members) AS members
      `);
      const stats = {
        servers: Number(row?.servers || 0),
        users: Number(row?.users || 0),
        members: Number(row?.members || 0),
      };
      return sendHtml(res, renderLandingPage(cfg, stats, currentUser));
    }

    if (pathname === '/tools/calculator' || pathname === '/tools/calculator/') {
      return sendHtml(res, renderPullCalculatorPage(cfg, currentUser));
    }

    if (pathname === '/teams/accept' || pathname === '/teams/accept/') {
      const rawTok = String(urlObj.searchParams.get('token') || '').trim();
      if (!rawTok) {
        return sendHtml(res, renderMessagePage(cfg, 'Invalid Invite', 'Missing team invitation token.', true, '/dashboard'), 400);
      }
      if (!currentUser) {
        sess.pendingTeamInvite = rawTok;
        flash(sess, 'info', 'Sign in or create an account to accept your team invitation.');
        await saveSession(sid, sess);
        return redirect(res, appPath(cfg, '/login/'));
      }
      const tokHash = crypto.createHash('sha256').update(rawTok).digest('hex');
      const inviteRow = await db.get('SELECT * FROM team_members WHERE invite_token_hash = ?', tokHash);
      if (!inviteRow) {
        return sendHtml(res, renderMessagePage(cfg, 'Invite Expired', 'This team invitation link is invalid or revoked.', true, '/dashboard'), 404);
      }
      if (inviteRow.owner.toLowerCase() === currentUser.username.toLowerCase()) {
        return redirect(res, appPath(cfg, '/dashboard/teams'));
      }
      await db.run(
        "UPDATE team_members SET member_username = ?, status = 'active' WHERE id = ?",
        currentUser.username,
        inviteRow.id
      );
      await addAuditLog(inviteRow.owner, 'team', `${currentUser.username} accepted staff invite (${inviteRow.role_label})`);
      flash(sess, 'success', `Joined ${inviteRow.owner}'s workspace as ${inviteRow.role_label}!`);
      await saveSession(sid, sess);
      return redirect(res, appPath(cfg, '/dashboard'));
    }

      if (pathname === '/terms/' || pathname === '/terms') {
        return sendHtml(res, renderTermsPage(cfg));
      }

      if (pathname === '/discord/' || pathname === '/discord') {
        const target = isValidHttpUrl(cfg.discordSupport) ? cfg.discordSupport : isValidHttpUrl(cfg.discordInvite) ? cfg.discordInvite : null;
        if (target) return redirect(res, target);
        return sendHtml(res, renderMessagePage(cfg, 'Discord', 'Set DISCORD_SUPPORT_URL or DISCORD_CLIENT_ID in .env.'));
      }

      if (pathname === '/telegram/' || pathname === '/telegram') {
        if (isValidHttpUrl(cfg.telegramUrl)) return redirect(res, cfg.telegramUrl);
        return sendHtml(res, renderMessagePage(cfg, 'Telegram', 'Set TELEGRAM_URL in .env.'));
      }

      // Unified OAuth Login/Link finisher helper
      const completeOAuthLogin = async (provider, profile, stateMeta) => {
        const resProv = await findOrCreateOAuthUser(db, {
          provider,
          providerId: profile.id,
          email: profile.email,
          emailVerified: profile.emailVerified !== false,
          displayName: profile.name,
          avatarUrl: profile.avatarUrl,
          linkToUsername: stateMeta?.linkUser || null,
        });
        if (!resProv.ok) {
          return sendHtml(
            res,
            renderMessagePage(
              cfg,
              'Authentication Error',
              resProv.error || 'Account sign-in failed.',
              true,
              stateMeta?.linkUser ? '/dashboard/settings' : '/login/'
            ),
            403
          );
        }

        const user = resProv.user;
        const providerTitle = provider.charAt(0).toUpperCase() + provider.slice(1);
        if (resProv.linked) {
          await addAuditLog(user.username, 'auth', `Connected ${providerTitle} login account`);
          if (!sess.username) {
            const nextWrap = await rotateSession(sid, res, cfg, { username: user.username });
            flash(nextWrap.data, 'success', `${providerTitle} account linked to ${user.username}!`);
            await saveSession(nextWrap.sid, nextWrap.data);
          } else {
            flash(sess, 'success', `${providerTitle} account linked to ${user.username}!`);
            await saveSession(sid, sess);
          }
          return redirect(res, appPath(cfg, '/dashboard/settings'));
        }

        await addAuditLog(
          user.username,
          'auth',
          resProv.created ? `Registered via ${providerTitle} (${profile.name || user.username})` : `Signed in via ${providerTitle} (${profile.name || user.username})`
        );
        if (resProv.created && (await getPublicEmailStatus(cfg)).configured && user.email && !user.email.endsWith('.oauth.local')) {
          runBackground(
            sendWelcomeEmail(cfg, {
              to: user.email,
              username: user.username,
              dashboardUrl: `${cfg.appUrl}/dashboard`,
            })
          );
        }

        const nextWrap = await rotateSession(sid, res, cfg, {
          username: user.username,
          pendingTeamInvite: stateMeta?.pendingTeamInvite || sess.pendingTeamInvite || null,
        });
        if (resProv.created) {
          flash(nextWrap.data, 'success', `Welcome to ${cfg.appName}! Your workspace is ready.`);
          await saveSession(nextWrap.sid, nextWrap.data);
        }
        return redirect(res, appPath(cfg, '/dashboard'));
      };

      // Google OAuth Starter (/auth/google-login)
      if (pathname === '/auth/google-login') {
        const providers = await getEffectiveAuthProviders(cfg);
        if (!providers.google.enabled) {
          return sendHtml(
            res,
            renderMessagePage(
              cfg,
              'Google Sign-In Setup Required',
              `Configure Google OAuth Client ID & Secret in Dashboard -> Settings (or set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET). Authorized Redirect URI: ${providers.google.redirectUri}`,
              true,
              currentUser ? '/dashboard/settings' : '/login/'
            ),
            400
          );
        }
        const isLink = urlObj.searchParams.get('link') === '1' && Boolean(currentUser);
        const stateTok = await issueOAuthState(db, cfg.sessionSecret, 'google', {
          pendingTeamInvite: sess.pendingTeamInvite || null,
          linkUser: isLink ? currentUser.username : null,
        });
        const p = new URLSearchParams({
          client_id: providers.google.clientId,
          redirect_uri: providers.google.redirectUri,
          response_type: 'code',
          scope: 'openid email profile',
          prompt: 'select_account',
          state: stateTok,
        });
        return redirect(res, `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`);
      }

      // Google OAuth Callback (/auth/google/callback)
      if (pathname === '/auth/google/callback' || pathname === '/auth/google/callback/') {
        const oauthError = urlObj.searchParams.get('error');
        const code = urlObj.searchParams.get('code');
        const state = urlObj.searchParams.get('state') || '';
        if (oauthError) return sendHtml(res, renderMessagePage(cfg, 'Google Sign-In Cancelled', `Google error: ${oauthError}`, true, '/login/'), 400);
        if (!code) return sendHtml(res, renderMessagePage(cfg, 'Google Sign-In Error', 'Missing authorization code.', true, '/login/'), 400);

        const stateMeta = await consumeOAuthState(db, cfg.sessionSecret, 'google', state);
        if (!stateMeta.ok) {
          return sendHtml(res, renderMessagePage(cfg, 'Session Expired', 'Google login state expired or invalid. Please try again.', true, '/login/'), 400);
        }
        const providers = await getEffectiveAuthProviders(cfg);
        if (!providers.google.enabled) {
          return sendHtml(res, renderMessagePage(cfg, 'Config Error', 'Google OAuth credentials are not configured.', true, '/login/'), 500);
        }
        const ex = await exchangeGoogleCode({
          clientId: providers.google.clientId,
          clientSecret: providers.google.clientSecret,
          redirectUri: providers.google.redirectUri,
          code,
        });
        if (!ex.ok) {
          return sendHtml(res, renderMessagePage(cfg, 'Google Sign-In Error', ex.error, true, '/login/'), 400);
        }
        return completeOAuthLogin('google', ex, stateMeta);
      }

      // Apple OAuth Starter (/auth/apple-login)
      if (pathname === '/auth/apple-login') {
        const providers = await getEffectiveAuthProviders(cfg);
        if (!providers.apple.enabled) {
          return sendHtml(
            res,
            renderMessagePage(
              cfg,
              'Sign in with Apple Setup Required',
              `Configure Apple Services ID, Team ID, Key ID & .p8 Private Key in Dashboard -> Settings (or set APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY). Return URL: ${providers.apple.redirectUri}`,
              true,
              currentUser ? '/dashboard/settings' : '/login/'
            ),
            400
          );
        }
        const isLink = urlObj.searchParams.get('link') === '1' && Boolean(currentUser);
        const stateTok = await issueOAuthState(db, cfg.sessionSecret, 'apple', {
          pendingTeamInvite: sess.pendingTeamInvite || null,
          linkUser: isLink ? currentUser.username : null,
        });
        const p = new URLSearchParams({
          client_id: providers.apple.clientId,
          redirect_uri: providers.apple.redirectUri,
          response_type: 'code',
          scope: 'name email',
          response_mode: 'form_post',
          state: stateTok,
        });
        return redirect(res, `https://appleid.apple.com/auth/authorize?${p.toString()}`);
      }

      // Apple OAuth Callback (/auth/apple/callback — supports Apple form_post POST or GET)
      if (pathname === '/auth/apple/callback' || pathname === '/auth/apple/callback/') {
        const paramsObj = req.method === 'POST' ? await readFormBody(req) : Object.fromEntries(urlObj.searchParams.entries());
        const oauthError = paramsObj.error;
        const code = paramsObj.code;
        const state = paramsObj.state || '';
        if (oauthError) return sendHtml(res, renderMessagePage(cfg, 'Apple Sign-In Cancelled', `Apple error: ${oauthError}`, true, '/login/'), 400);
        if (!code) return sendHtml(res, renderMessagePage(cfg, 'Apple Sign-In Error', 'Missing authorization code.', true, '/login/'), 400);

        const stateMeta = await consumeOAuthState(db, cfg.sessionSecret, 'apple', state);
        if (!stateMeta.ok) {
          return sendHtml(res, renderMessagePage(cfg, 'Session Expired', 'Apple login state expired or invalid. Please try again.', true, '/login/'), 400);
        }
        const providers = await getEffectiveAuthProviders(cfg);
        if (!providers.apple.enabled) {
          return sendHtml(res, renderMessagePage(cfg, 'Config Error', 'Apple Sign-In credentials are not configured.', true, '/login/'), 500);
        }
        const ex = await exchangeAppleCode({
          clientId: providers.apple.clientId,
          teamId: providers.apple.teamId,
          keyId: providers.apple.keyId,
          privateKey: providers.apple.privateKey,
          redirectUri: providers.apple.redirectUri,
          code,
          userJson: paramsObj.user || '',
        });
        if (!ex.ok) {
          return sendHtml(res, renderMessagePage(cfg, 'Apple Sign-In Error', ex.error, true, '/login/'), 400);
        }
        return completeOAuthLogin('apple', ex, stateMeta);
      }

      // RevCord Passwordless Email Magic Sign-In Callback (/auth/magic)
      if (pathname === '/auth/magic' || pathname === '/auth/magic/') {
        const rawTok = String(urlObj.searchParams.get('token') || '').trim();
        if (!rawTok) {
          return sendHtml(res, renderMessagePage(cfg, 'Invalid Link', 'Missing sign-in link token.', true, '/login/'), 400);
        }
        const tokHash = crypto.createHash('sha256').update(rawTok).digest('hex');
        const row = await db.get('SELECT * FROM magic_links WHERE token_hash = ? AND used = 0 AND expires_at >= ?', tokHash, Date.now());
        if (!row) {
          return sendHtml(res, renderMessagePage(cfg, 'Link Expired', 'This sign-in link has already been used or expired. Request a new one from Sign In.', true, '/login/'), 400);
        }
        const user = await db.get('SELECT * FROM users WHERE id = ?', row.user_id);
        if (!user || user.banned !== null) {
          return sendHtml(res, renderMessagePage(cfg, 'Sign-In Blocked', user?.banned ? `Banned: ${user.banned}` : 'Account not found.', true, '/login/'), 403);
        }
        await db.run('UPDATE magic_links SET used = 1 WHERE id = ?', row.id);
        await addAuditLog(user.username, 'auth', 'Signed in via passwordless email link');
        await rotateSession(sid, res, cfg, { username: user.username, pendingTeamInvite: sess.pendingTeamInvite || null });
        return redirect(res, appPath(cfg, '/dashboard'));
      }

      // Discord Login OAuth starter
      if (pathname === '/auth/discord-login') {
        const providers = await getEffectiveAuthProviders(cfg);
        if (!providers.discord.enabled) {
          return sendHtml(
            res,
            renderMessagePage(
              cfg,
              'Discord Login Setup Required',
              `Configure Discord OAuth Client ID & Secret in Dashboard -> Settings (or set DISCORD_CLIENT_ID & DISCORD_CLIENT_SECRET). Redirect URI: ${providers.discord.redirectUri}`,
              true,
              currentUser ? '/dashboard/settings' : '/login/'
            ),
            400
          );
        }
        const isLink = urlObj.searchParams.get('link') === '1' && Boolean(currentUser);
        const stateTok = await issueOAuthState(db, cfg.sessionSecret, 'discord', {
          pendingTeamInvite: sess.pendingTeamInvite || null,
          linkUser: isLink ? currentUser.username : null,
        });
        const p = new URLSearchParams({
          client_id: providers.discord.clientId,
          redirect_uri: providers.discord.redirectUri,
          response_type: 'code',
          scope: 'identify email',
          state: `login:${stateTok}`,
        });
        return redirect(res, `https://discord.com/oauth2/authorize?${p.toString()}`);
      }

      // Sign In
      if (pathname === '/login/' || pathname === '/login') {
        if (currentUser) return redirect(res, appPath(cfg, '/dashboard'));
        let errMsg = null;
        let okMsg = null;
        let prefillUser = '';
        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if ('send_magic_link' in body) {
            const magicEmail = String(body.magic_email || '').trim();
            if (!verifyCsrf(sess, body)) errMsg = 'Invalid security token. Refresh and try again.';
            else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(magicEmail)) errMsg = 'Enter a valid email address.';
            else {
              okMsg = 'If an active account matches that email and email delivery is enabled, a one-click sign-in link has been sent.';
              const targetUser = await db.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?) AND banned IS NULL', magicEmail);
              if (targetUser && (await getPublicEmailStatus(cfg)).configured) {
                const rawTok = crypto.randomBytes(32).toString('hex');
                const tokHash = crypto.createHash('sha256').update(rawTok).digest('hex');
                await db.run('INSERT INTO magic_links (user_id, token_hash, expires_at, used) VALUES (?, ?, ?, 0)', targetUser.id, tokHash, Date.now() + 15 * 60 * 1000);
                const loginUrl = `${cfg.appUrl}${appPath(cfg, `/auth/magic?token=${rawTok}`)}`;
                await sendMagicLoginEmail(cfg, { to: targetUser.email, username: targetUser.username, loginUrl });
                await addAuditLog(targetUser.username, 'auth', 'Passwordless sign-in link emailed');
              }
            }
            const authProviders = await getPublicAuthProvidersStatus(cfg);
            return sendHtml(res, renderLoginPage(cfg, sess, errMsg, prefillUser, authProviders, okMsg));
          }

          prefillUser = sanitize(body.username) || '';
          const pw = String(body.password || '');
          if (!verifyCsrf(sess, body)) errMsg = 'Invalid security token. Refresh and try again.';
          else if (!prefillUser || !pw) errMsg = 'Enter username/email and password.';
          else {
            const row = await db.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)', prefillUser, prefillUser);
            if (!row) errMsg = 'Account does not exist.';
            else if (row.banned !== null) errMsg = 'Banned: ' + row.banned;
            else if (!verifyPassword(pw, row.password)) errMsg = 'Invalid password.';
            else if (row.twofactor) {
              const code = sanitize(body.twofactor) || '';
              if (!code) errMsg = 'Two-factor code required.';
              else if (!verifyTotpCode(row.googleAuthCode, code, 2)) errMsg = 'Invalid 2FA code.';
            }
            if (!errMsg) {
              const ip = getClientIp(req, cfg.useCloudflare);
              await addAuditLog(row.username, 'auth', `Signed in from ${ip}`);
              if (row.notify_account) {
                const em = cfg.emojis || {};
                await sendWebhook(cfg.authLogWebhook, '', `${cfg.appName} Auth Logs`, [{
                  title: `${em.lock || '🔒'} Account Signed In`,
                  color: 0x06b6d4,
                  timestamp: new Date().toISOString(),
                  fields: [
                    { name: `${em.users || '👤'} Account`, value: `**${row.username}**`, inline: true },
                    { name: `${em.globe || '🌐'} IP Address`, value: `\`${ip}\``, inline: true },
                  ],
                }]);
                if ((await getPublicEmailStatus(cfg)).configured) {
                  runBackground(
                    sendSecurityAlertEmail(cfg, {
                      to: row.email,
                      username: row.username,
                      eventTitle: 'New Sign-In Detected',
                      eventDetail: 'Someone signed in to your RevCord account.',
                      ip,
                      settingsUrl: `${cfg.appUrl}/dashboard/settings`,
                    })
                  );
                }
              }
              await rotateSession(sid, res, cfg, {
                username: row.username,
                pendingTeamInvite: sess.pendingTeamInvite || null,
              });
              return redirect(res, appPath(cfg, '/dashboard'));
            }
          }
        }
        const authProviders = await getPublicAuthProvidersStatus(cfg);
        return sendHtml(res, renderLoginPage(cfg, sess, errMsg, prefillUser, authProviders, okMsg));
      }

      // Register
      if (pathname === '/register/' || pathname === '/register') {
        if (currentUser) return redirect(res, appPath(cfg, '/dashboard'));
        const userCount = (await db.get('SELECT COUNT(*) AS cnt FROM users')).cnt;
        let errMsg = null;
        let prefill = {};
        if (req.method === 'POST') {
          const body = await readFormBody(req);
          const un = sanitize(body.username) || '';
          const email = String(body.email || '').trim();
          const pw = String(body.password || '');
          prefill = { username: un, email };

          if (!verifyCsrf(sess, body)) errMsg = 'Invalid security token.';
          else if (!(await verifyRecaptcha(cfg.recaptchaSecretKey, body.recaptcha_response))) errMsg = 'Human check failed.';
          else if (!/^[A-Za-z0-9_-]{3,32}$/.test(un)) errMsg = 'Username must be 3-32 characters (letters, numbers, - or _).';
          else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errMsg = 'Please enter a valid email.';
          else if (pw.length < 6) errMsg = 'Password must be at least 6 characters.';
          else if (await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', un)) errMsg = 'Username already taken.';
          else if (await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', email)) errMsg = 'Email already registered.';
          else {
            const isFirst = userCount === 0;
            const role = isFirst ? 'admin' : 'member';
            const recKey = 'RC-' + crypto.randomBytes(12).toString('hex').toUpperCase();
            await db.run(
              'INSERT INTO users (username, email, password, role, admin, recovery_key) VALUES (?, ?, ?, ?, ?, ?)',
              un,
              email,
              hashPassword(pw),
              role,
              isFirst ? 1 : 0,
              recKey
            );
            await addAuditLog(un, 'auth', `Account registered (${role})`);
            const em = cfg.emojis || {};
            await sendWebhook(cfg.authLogWebhook, '', `${cfg.appName} Auth Logs`, [{
              title: `${em.sparkle || '✨'} New User Registered`,
              color: 0x10f5a8,
              timestamp: new Date().toISOString(),
              fields: [
                { name: `${em.users || '👤'} Username`, value: `**${un}**`, inline: true },
                { name: `${em.shield || '🛡️'} Role`, value: role, inline: true },
              ],
            }]);
            if ((await getPublicEmailStatus(cfg)).configured) {
              runBackground(
                sendWelcomeEmail(cfg, {
                  to: email,
                  username: un,
                  dashboardUrl: `${cfg.appUrl}/dashboard`,
                })
              );
            }
            const nextWrap = await rotateSession(sid, res, cfg, {
              username: un,
              pendingTeamInvite: sess.pendingTeamInvite || null,
            });
            flash(nextWrap.data, 'success', `Welcome to ${cfg.appName}! Add your Discord bot or create your first server.`);
            await saveSession(nextWrap.sid, nextWrap.data);
            return redirect(res, appPath(cfg, '/dashboard'));
          }
        }
        const authProviders = await getPublicAuthProvidersStatus(cfg);
        return sendHtml(res, renderRegisterPage(cfg, sess, errMsg, prefill, userCount === 0, authProviders));
      }

      // Forgot Password (Real SMTP / Resend / Mailjet Link)
      if (pathname === '/forgot/' || pathname === '/forgot') {
        if (currentUser) return redirect(res, appPath(cfg, '/dashboard'));
        let errMsg = null;
        let okMsg = null;
        if (req.method === 'POST') {
          const body = await readFormBody(req);
          const email = String(body.email || '').trim();
          if (!verifyCsrf(sess, body)) errMsg = 'Invalid security token.';
          else if (!(await verifyRecaptcha(cfg.recaptchaSecretKey, body.recaptcha_response))) errMsg = 'Human verification failed.';
          else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errMsg = 'Please enter a valid email address.';
          else if (!(await getPublicEmailStatus(cfg)).configured) {
            errMsg = 'Email delivery is not configured yet. Ask your admin to set SMTP / Gmail App Password in Settings -> Email Delivery.';
          } else {
            const user = await db.get('SELECT id, username, email FROM users WHERE LOWER(email) = LOWER(?)', email);
            if (!user) {
              okMsg = 'If an account matches that email, a password reset link has been sent.';
            } else {
              const rawToken = crypto.randomBytes(32).toString('hex');
              const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
              const expiresAt = Date.now() + 30 * 60 * 1000;
              await db.run('DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?', user.id, Date.now());
              await db.run('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)', user.id, tokenHash, expiresAt);
              const resetUrl = `${cfg.appUrl}${appPath(cfg, `/reset-password?token=${encodeURIComponent(rawToken)}`)}`;
              const mailRes = await sendPasswordResetEmail(cfg, { to: user.email, username: user.username, resetUrl });
              if (mailRes.ok) {
                okMsg = `Reset email sent via ${mailRes.provider.toUpperCase()}! Check your inbox and spam folder.`;
              } else {
                errMsg = `Email delivery failed (${mailRes.provider}): ${mailRes.error}`;
              }
            }
          }
        }
        return sendHtml(res, renderForgotPage(cfg, sess, errMsg, okMsg));
      }

      // Reset Password via Email Token (/reset-password)
      if (pathname === '/reset-password' || pathname === '/reset-password/') {
        const rawToken = String(urlObj.searchParams.get('token') || '').trim();
        let errMsg = null;
        let okMsg = null;

        const lookupToken = async (tok) => {
          if (!tok) return null;
          const h = crypto.createHash('sha256').update(tok).digest('hex');
          return db.get('SELECT * FROM password_resets WHERE token_hash = ? AND used = 0 AND expires_at >= ?', h, Date.now());
        };

        let resetRow = await lookupToken(rawToken);
        let activeTok = rawToken;

        if (req.method === 'POST') {
          const body = await readFormBody(req);
          activeTok = String(body.token || rawToken || '').trim();
          resetRow = await lookupToken(activeTok);
          const pw = String(body.password || '');
          const confirmPw = String(body.confirm_password || '');
          if (!verifyCsrf(sess, body)) errMsg = 'Invalid security token.';
          else if (!resetRow) errMsg = 'This password reset link is invalid or expired.';
          else if (pw.length < 6) errMsg = 'Password must be at least 6 characters.';
          else if (pw !== confirmPw) errMsg = 'Passwords do not match.';
          else {
            const uRow = await db.get('SELECT id, username FROM users WHERE id = ?', resetRow.user_id);
            if (!uRow) errMsg = 'Account no longer exists.';
            else {
              await db.run('UPDATE users SET password = ? WHERE id = ?', hashPassword(pw), uRow.id);
              await db.run('UPDATE password_resets SET used = 1 WHERE id = ?', resetRow.id);
              await addAuditLog(uRow.username, 'auth', 'Password reset completed via email token');
              okMsg = 'Password updated! You can now sign in with your new password.';
            }
          }
        } else if (rawToken && !resetRow) {
          errMsg = 'This password reset link is invalid or has expired. Request a new one from Forgot Password.';
        }

        return sendHtml(
          res,
          renderResetPasswordPage(cfg, sess, {
            token: activeTok,
            valid: Boolean(resetRow),
            errMsg,
            okMsg,
          })
        );
      }

      // Unified Discord OAuth2 Callback (/auth/)
      if (pathname === '/auth/' || pathname === '/auth') {
        const code = urlObj.searchParams.get('code');
        const state = urlObj.searchParams.get('state') || '';
        const oauthError = urlObj.searchParams.get('error');

        if (oauthError) return sendHtml(res, renderMessagePage(cfg, 'Authorization Cancelled', `Discord error: ${oauthError}`, true), 400);
        if (!code) return sendHtml(res, renderMessagePage(cfg, 'Authorization Error', 'Missing OAuth2 authorization code.', true), 400);

        // Flow 1: Sign in with Discord
        if (state.startsWith('login:')) {
          const stateMeta = await consumeOAuthState(db, cfg.sessionSecret, 'discord', state.slice(6));
          if (!stateMeta.ok) {
            return sendHtml(res, renderMessagePage(cfg, 'Invalid State', 'Login session expired. Try again.', true, '/login/'), 400);
          }
          const providers = await getEffectiveAuthProviders(cfg);
          if (!providers.discord.enabled) {
            return sendHtml(res, renderMessagePage(cfg, 'Config Error', 'Discord Login credentials are not configured.', true, '/login/'), 500);
          }
          const tRes = await fetch('https://discord.com/api/v10/oauth2/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              grant_type: 'authorization_code',
              client_id: providers.discord.clientId,
              client_secret: providers.discord.clientSecret,
              redirect_uri: providers.discord.redirectUri,
              code,
            }).toString(),
          });
          const tJson = await tRes.json().catch(() => null);
          if (!tRes.ok || !tJson?.access_token) {
            return sendHtml(res, renderMessagePage(cfg, 'OAuth Error', tJson?.error_description || 'Discord login failed.', true, '/login/'), 400);
          }
          const meRes = await fetch('https://discord.com/api/v10/users/@me', {
            headers: { Authorization: `Bearer ${tJson.access_token}` },
          });
          const me = await meRes.json().catch(() => null);
          if (!meRes.ok || !me?.id) {
            return sendHtml(res, renderMessagePage(cfg, 'OAuth Error', 'Could not read Discord profile.', true, '/login/'), 400);
          }
          const avatarUrl = me.avatar ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png` : '';
          return completeOAuthLogin(
            'discord',
            {
              id: String(me.id),
              email: String(me.email || '').trim(),
              emailVerified: me.verified !== false,
              name: String(me.username || 'discord_user'),
              avatarUrl,
            },
            stateMeta
          );
        }

        // Flow 2: Member Verify OAuth
        let validState = Boolean(sess.oauthState && state === sess.oauthState);
        if (!validState && /^\d+$/.test(state)) {
          const srv = await db.get('SELECT owner, name, guildid FROM servers WHERE guildid = ? AND banned IS NULL AND deleted_at IS NULL', state);
          if (srv) {
            sess.verifyOwner = srv.owner;
            sess.verifyName = srv.name;
            sess.verifyGuildId = srv.guildid;
            validState = true;
          }
        }
        if (!validState || !sess.verifyOwner || !sess.verifyName) {
          return sendHtml(res, renderMessagePage(cfg, 'Session Expired', 'Verification session expired. Reopen the verify link.', true), 400);
        }
        sess.oauthState = null;

        const srvRow = await db.get('SELECT * FROM servers WHERE owner = ? AND name = ? AND deleted_at IS NULL', sess.verifyOwner, sess.verifyName);
        const botCfg = await resolveServerBotConfig(db, cfg, srvRow);
        if (!botCfg.clientId || !botCfg.clientSecret) {
          return sendHtml(res, renderMessagePage(cfg, 'Configuration Error', 'Discord OAuth Client ID / Secret are not configured for this server.', true), 500);
        }

        const tRes = await fetch('https://discord.com/api/v10/oauth2/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            client_id: botCfg.clientId,
            client_secret: botCfg.clientSecret,
            redirect_uri: cfg.redirectUri,
            code,
          }).toString(),
          signal: AbortSignal.timeout(12000),
        });
        const tokenData = await tRes.json().catch(() => null);
        if (!tRes.ok || !tokenData?.access_token || !tokenData?.refresh_token) {
          return sendHtml(res, renderMessagePage(cfg, 'OAuth Error', tokenData?.error_description || 'Could not exchange Discord code.', true), 400);
        }

        sess.accessToken = tokenData.access_token;
        sess.refreshToken = tokenData.refresh_token;
        await saveSession(sid, sess);
        const verifyBackUrl = sess.verifyUseShort
          ? `${cfg.appUrl}/v/${encodeURIComponent(sess.verifyName)}`
          : `${cfg.verifyUri}${encodeURIComponent(sess.verifyOwner)}/${encodeURIComponent(sess.verifyName)}`;
        return redirect(res, verifyBackUrl);
      }

      // Public Verify Endpoint (/v/{slug} or /verify/{owner}/{server})
      if (pathname.startsWith('/verify/') || pathname.startsWith('/v/')) {
        const isShort = pathname.startsWith('/v/');
        const pieces = pathname.replace(/^\/+|\/+$/g, '').split('/');
        const owner = isShort ? null : (pieces[1] ? sanitize(decodeURIComponent(pieces[1])) : null);
        const srvName = isShort
          ? (pieces[1] ? sanitize(decodeURIComponent(pieces[1])) : null)
          : (pieces[2] ? sanitize(decodeURIComponent(pieces[2])) : null);

        let status = null;
        let joinErrorMsg = null;
        let serverTitle = srvName || 'Invalid Verification Link';
        let serverPic = '/assets/default-avatar.svg';
        let bannedReason = null;
        let srvRow = null;

        if ((!isShort && (!owner || !srvName)) || (isShort && !srvName)) {
          status = 'invalidlink';
        } else {
          srvRow = isShort
            ? await db.get('SELECT * FROM servers WHERE name = ? AND deleted_at IS NULL LIMIT 1', srvName)
            : await db.get('SELECT * FROM servers WHERE owner = ? AND name = ? AND deleted_at IS NULL', owner, srvName);
          if (!srvRow) {
            status = 'noserver';
            serverTitle = 'Server Not Found';
          } else {
            serverTitle = srvRow.display_name || srvRow.name;
            if (srvRow.pic && (isValidHttpUrl(srvRow.pic) || srvRow.pic.startsWith('/'))) serverPic = srvRow.pic;
            bannedReason = srvRow.banned;
            if (!bannedReason && srvRow.guildid) {
              const bRow = await db.get('SELECT reason FROM banned WHERE server = ?', String(srvRow.guildid));
              if (bRow) bannedReason = bRow.reason || 'Terms violation';
            }
            if (bannedReason) {
              sess.accessToken = null;
              sess.refreshToken = null;
              status = 'banned';
            } else if (!srvRow.guildid) {
              status = 'notconfigured';
            } else {
              sess.verifyOwner = srvRow.owner;
              sess.verifyName = srvRow.name;
              sess.verifyGuildId = srvRow.guildid;
              sess.verifyUseShort = isShort;
            }
          }
        }

        const botCfg = await resolveServerBotConfig(db, cfg, srvRow);

        if (!status && sess.accessToken && srvRow) {
          const accessToken = sess.accessToken;
          const refreshToken = sess.refreshToken || '';
          sess.accessToken = null;
          sess.refreshToken = null;

          const meRes = await fetch('https://discord.com/api/v10/users/@me', {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: AbortSignal.timeout(12000),
          });
          const discordUser = await meRes.json().catch(() => null);

          if (!meRes.ok || !discordUser?.id || !/^\d+$/.test(String(discordUser.id))) {
            status = 'authfailed';
          } else {
            const uid = String(discordUser.id);
            const dName = discordUser.discriminator && discordUser.discriminator !== '0'
              ? `${discordUser.username}#${discordUser.discriminator}`
              : discordUser.username;
            const dAvatar = discordUser.avatar ? `https://cdn.discordapp.com/avatars/${uid}/${discordUser.avatar}.png` : null;
            const ip = getClientIp(req, cfg.useCloudflare);
            const { uaLabel, deviceHash } = parseCompactBrowser(req);
            const nitroLabel = parseNitroTier(discordUser.premium_type);
            const collectedEmail = discordUser.email ? String(discordUser.email).slice(0, 255) : null;
            const guildId = String(srvRow.guildid);
            const blockPing = srvRow.notify_block_role_id ? `<@&${srvRow.notify_block_role_id}>` : '';

            // 1. Check Minimum Account Age (Discord Snowflake epoch)
            let securityBlocked = false;
            const minAge = Number(srvRow.min_account_age_days || 0);
            if (minAge > 0) {
              const createdMs = Number((BigInt(uid) >> 22n) + 1420070400000n);
              const ageDays = (Date.now() - createdMs) / 86400000;
              if (ageDays < minAge) {
                securityBlocked = true;
                status = 'account_too_young';
                await addAuditLog(srvRow.owner, 'account_age_blocked', `Blocked young account ${dName} (${uid}, ${ageDays.toFixed(1)}d < ${minAge}d)`, { serverId: srvRow.id, guildid: guildId });
                await sendWebhook(srvRow.webhook, blockPing, `${cfg.appName} Security`, [{
                  title: `${cfg.emojis?.warn || '🚨'} Account Age Check Failed`,
                  color: 0xef4444,
                  timestamp: new Date().toISOString(),
                  fields: [
                    { name: `${cfg.emojis?.users || '👤'} User`, value: `${dName} (\`${uid}\`)`, inline: true },
                    { name: 'Age / Required', value: `${Math.floor(ageDays)}d / ${minAge}d`, inline: true },
                  ],
                }]);
              }
            }

            // 2. Check VPN & Mobile Wireless Networks
            if (!securityBlocked && (srvRow.vpncheck === 1 || srvRow.block_mobile === 1) && ip !== '127.0.0.1' && ip !== '::1' && ip !== '0.0.0.0') {
              let pcUrl = `https://proxycheck.io/v2/${encodeURIComponent(ip)}?vpn=1&asn=1`;
              if (cfg.proxycheckKey) pcUrl += `&key=${encodeURIComponent(cfg.proxycheckKey)}`;
              try {
                const pcRes = await fetch(pcUrl, { signal: AbortSignal.timeout(8000) });
                const pcJson = await pcRes.json();
                const info = pcJson?.[ip];
                if (srvRow.vpncheck === 1 && info?.proxy === 'yes') {
                  securityBlocked = true;
                  status = 'vpndetect';
                  await addAuditLog(srvRow.owner, 'vpn_blocked', `Blocked VPN/Proxy ${dName} (${uid}) from ${ip}`, { serverId: srvRow.id, guildid: guildId });
                  await sendWebhook(srvRow.webhook, blockPing, `${cfg.appName} Security`, [{
                    title: `${(cfg.emojis?.warn || '🚨')} Failed VPN Check`,
                    color: 0xef4444,
                    timestamp: new Date().toISOString(),
                    fields: [
                      { name: `${cfg.emojis?.users || '👤'} User`, value: `${dName} (\`${uid}\`)`, inline: true },
                      { name: `${cfg.emojis?.globe || '🌐'} Client IP`, value: `\`${ip}\``, inline: true },
                    ],
                  }]);
                } else if (srvRow.block_mobile === 1 && String(info?.type || '').toLowerCase() === 'wireless') {
                  securityBlocked = true;
                  status = 'mobile_blocked';
                  await addAuditLog(srvRow.owner, 'mobile_blocked', `Blocked wireless mobile IP ${dName} (${uid}) from ${ip}`, { serverId: srvRow.id, guildid: guildId });
                }
              } catch {
                // Ignore proxycheck network errors
              }
            }

            // 3. Country Firewall & Geo Lookup
            let country = 'Unknown';
            if (!securityBlocked) {
              const cfCountry = req.headers['cf-ipcountry'] ? String(req.headers['cf-ipcountry']) : null;
              country = cfCountry || (await lookupIpCountry(ip));
              const fwMode = srvRow.firewall_mode || 'off';
              const fwList = String(srvRow.firewall_countries || '').split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);
              if (fwMode === 'block' && fwList.includes(country.toLowerCase())) {
                securityBlocked = true;
                status = 'country_blocked';
                await addAuditLog(srvRow.owner, 'firewall_blocked', `Country firewall blocked ${dName} (${country})`, { serverId: srvRow.id, guildid: guildId });
              } else if (fwMode === 'allow' && fwList.length > 0 && !fwList.includes(country.toLowerCase())) {
                securityBlocked = true;
                status = 'country_blocked';
                await addAuditLog(srvRow.owner, 'firewall_blocked', `Country firewall rejected non-whitelisted ${dName} (${country})`, { serverId: srvRow.id, guildid: guildId });
              }
            }

            // 4. Check Blacklist (Discord User ID, IP, or Country)
            const blacklisted = !securityBlocked && srvRow.block_scammers !== 0
              ? await db.get(
                  'SELECT id FROM blacklist WHERE server = ? AND ("user" = ? OR ip = ? OR (country IS NOT NULL AND country != \'\' AND LOWER(country) = LOWER(?))) LIMIT 1',
                  guildId,
                  uid,
                  ip,
                  country
                )
              : null;

            if (!securityBlocked && blacklisted) {
              securityBlocked = true;
              status = 'blacklisted';
              await addAuditLog(srvRow.owner, 'blacklist_blocked', `Blocked blacklisted user ${dName} (${uid})`, { serverId: srvRow.id, guildid: guildId });
            }

            // 5. Alt Account IP & Device Fingerprint Screening
            let skipRoleForAlt = false;
            if (!securityBlocked && (srvRow.alt_detect === 1 || srvRow.no_role_alts === 1)) {
              const altRow = await db.get(
                'SELECT id, userid FROM members WHERE server = ? AND userid != ? AND (ip = ? OR (device_hash IS NOT NULL AND device_hash = ?)) LIMIT 1',
                guildId,
                uid,
                ip,
                deviceHash
              );
              if (altRow) {
                if (srvRow.alt_detect === 1) {
                  securityBlocked = true;
                  status = 'alt_blocked';
                  await addAuditLog(srvRow.owner, 'alt_blocked', `Alt detected for ${dName} (${uid}) matching IP ${ip}`, { serverId: srvRow.id, guildid: guildId });
                  await sendWebhook(srvRow.webhook, blockPing, `${cfg.appName} Security`, [{
                    title: `${cfg.emojis?.warn || '🚨'} Alt Account Blocked`,
                    color: 0xef4444,
                    timestamp: new Date().toISOString(),
                    fields: [
                      { name: `${cfg.emojis?.users || '👤'} User`, value: `${dName} (\`${uid}\`)`, inline: true },
                      { name: 'Matches User', value: `\`${altRow.userid}\``, inline: true },
                    ],
                  }]);
                } else if (srvRow.no_role_alts === 1) {
                  skipRoleForAlt = true;
                }
              }
            }

            if (!securityBlocked) {
              if (!botCfg.botToken) {
                status = 'nobot';
              } else {
                sess.lastVerifiedUid = uid;
                const joinTarget = skipRoleForAlt ? { ...srvRow, roleid: null } : srvRow;
                const joinRes = await addUserToGuild(cfg, botCfg.botToken, { userid: uid, access_token: accessToken }, joinTarget);
                if (joinRes.ok) {
                  if (srvRow.gateway_guild_id && /^\d{17,20}$/.test(String(srvRow.gateway_guild_id))) {
                    await addUserToGuild(cfg, botCfg.botToken, { userid: uid, access_token: accessToken }, { guildid: srvRow.gateway_guild_id }).catch(() => {});
                  }
                  await db.run(
                    `INSERT INTO members (userid, access_token, refresh_token, server, ip, discord_username, discord_avatar, email, country, device_hash, user_agent, nitro_type, authorized, verified_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'))
                     ON CONFLICT(userid, server) DO UPDATE SET
                       access_token = excluded.access_token,
                       refresh_token = excluded.refresh_token,
                       ip = excluded.ip,
                       discord_username = excluded.discord_username,
                       discord_avatar = excluded.discord_avatar,
                       email = COALESCE(excluded.email, members.email),
                       country = excluded.country,
                       device_hash = excluded.device_hash,
                       user_agent = excluded.user_agent,
                       nitro_type = excluded.nitro_type,
                       authorized = 1,
                       verified_at = datetime('now')`,
                    uid, accessToken, refreshToken, guildId, ip, dName, dAvatar, collectedEmail, country, deviceHash, uaLabel, nitroLabel
                  );

                  await addAuditLog(srvRow.owner, 'verify', `Verified ${dName} (${uid}) in ${srvRow.name}`, { serverId: srvRow.id, guildid: guildId });
                  const srvEmoji = srvRow.custom_emoji || cfg.emojis?.shield || '🛡️';
                  const verifyPing = srvRow.notify_verify_role_id ? `<@&${srvRow.notify_verify_role_id}>` : '';
                  const customDesc = srvRow.verify_log_template
                    ? String(srvRow.verify_log_template)
                        .replace(/\{user\}/gi, dName)
                        .replace(/\{userid\}/gi, uid)
                        .replace(/\{server\}/gi, srvRow.display_name || srvRow.name)
                        .replace(/\{country\}/gi, country)
                        .replace(/\{ip\}/gi, ip)
                    : undefined;
                  await sendWebhook(srvRow.webhook, verifyPing, `${cfg.appName} Verify`, [{
                    title: `${srvEmoji} Verified Member`,
                    description: customDesc,
                    color: 0x10b981,
                    timestamp: new Date().toISOString(),
                    fields: [
                      { name: 'Member', value: `${dName} (\`${uid}\`)`, inline: true },
                      { name: 'Location / IP', value: `${country} (\`${ip}\`)`, inline: true },
                      { name: 'Browser / Tier', value: `${uaLabel} (${nitroLabel})`, inline: true },
                      ...(collectedEmail ? [{ name: 'Email', value: `\`${collectedEmail}\``, inline: true }] : []),
                    ],
                  }]);
                  status = 'added';
                } else {
                  status = 'joinfailed';
                  joinErrorMsg = `HTTP ${joinRes.status}: ${joinRes.error}`;
                  await logError('VerifyJoin', 'server.verify', joinErrorMsg);
                }
              }
            }
          }
        }

        let passwordErrMsg = null;
        if (req.method === 'POST' && srvRow) {
          const body = await readFormBody(req);
          if ('unlock_verify' in body) {
            if (!verifyCsrf(sess, body)) {
              status = 'csrf';
            } else if (srvRow.verify_password && timingSafeStringMatch(body.verify_password_input || '', srvRow.verify_password)) {
              if (!sess.unlockedServers || typeof sess.unlockedServers !== 'object') sess.unlockedServers = {};
              sess.unlockedServers[String(srvRow.id)] = true;
            } else {
              status = 'password_wrong';
              passwordErrMsg = 'Incorrect server password. Please check and try again.';
            }
          } else if ('optout' in body) {
            if (!verifyCsrf(sess, body)) status = 'csrf';
            else if (!sess.lastVerifiedUid) status = 'notauthed';
            else if (srvRow.guildid) {
              const del = await db.run('DELETE FROM members WHERE userid = ? AND server = ?', sess.lastVerifiedUid, String(srvRow.guildid));
              if (del.changes > 0) {
                if (srvRow.roleid && botCfg.botToken) {
                  await fetch(`https://discord.com/api/v10/guilds/${srvRow.guildid}/members/${sess.lastVerifiedUid}/roles/${srvRow.roleid}`, {
                    method: 'DELETE',
                    headers: { Authorization: `Bot ${botCfg.botToken}` },
                    signal: AbortSignal.timeout(10000),
                  }).catch(() => {});
                }
                await addAuditLog(srvRow.owner, 'optout', `User ${sess.lastVerifiedUid} opted out of ${srvRow.name}`, { serverId: srvRow.id, guildid: srvRow.guildid });
                status = 'optedout';
              } else {
                status = 'neveroptedin';
              }
            }
          }
        }

        const isPasswordLocked = Boolean(srvRow?.verify_password && !sess.unlockedServers?.[String(srvRow.id)]);

        let discordOAuthUrl = null;
        if (srvRow && srvRow.guildid && !bannedReason && !isPasswordLocked && botCfg.clientId) {
          if (!sess.oauthState) sess.oauthState = crypto.randomBytes(16).toString('hex');
          const authParams = new URLSearchParams({
            client_id: botCfg.clientId,
            redirect_uri: cfg.redirectUri,
            response_type: 'code',
            scope: Number(srvRow.collect_email) === 0 ? 'identify guilds.join' : 'identify email guilds.join',
            state: sess.oauthState,
          });
          discordOAuthUrl = `https://discord.com/oauth2/authorize?${authParams.toString()}`;
        }

        let parsedSocialLinks = [];
        try {
          if (srvRow?.social_links_json) parsedSocialLinks = JSON.parse(srvRow.social_links_json);
        } catch {
          parsedSocialLinks = [];
        }

        await saveSession(sid, sess);
        return sendHtml(
          res,
          renderVerifyPage(cfg, sess, {
            serverTitle,
            serverPic,
            serverEmoji: srvRow?.custom_emoji || cfg.emojis?.shield || '🛡️',
            bannerUrl: srvRow?.banner_url || '',
            verifyBio: srvRow?.verify_bio || '',
            accentColor: srvRow?.accent_color || '#4f46e5',
            buttonText: srvRow?.button_text || 'Verify with Discord',
            socialLinks: parsedSocialLinks,
            requireCaptcha: Boolean(srvRow?.require_captcha),
            closeOnComplete: Boolean(srvRow?.close_on_complete),
            status,
            bannedReason,
            redirectUrl: srvRow?.redirecturl || '',
            discordOAuthUrl,
            allowActions: Boolean(srvRow && !bannedReason),
            hasClientId: Boolean(botCfg.clientId),
            passwordRequired: isPasswordLocked,
            passwordError: passwordErrMsg,
            joinError: joinErrorMsg,
          })
        );
      }

      // Logout
      if (pathname === '/dashboard/account/logout/' || pathname === '/dashboard/account/logout') {
        await destroySession(sid, res, cfg);
        return redirect(res, appPath(cfg, '/login/'));
      }

      // Public Member Marketplace (/market)
      if (pathname === '/market' || pathname === '/market/') {
        const category = String(urlObj.searchParams.get('category') || 'All').trim();
        const sort = String(urlObj.searchParams.get('sort') || 'newest').trim();
        const query = String(urlObj.searchParams.get('q') || '').trim();

        const rawListings = await db.all(`
          SELECT l.*, s.name AS server_name,
            (SELECT COUNT(*) FROM members m WHERE m.server = l.guildid AND m.authorized = 1) AS auth_count
          FROM market_listings l
          LEFT JOIN servers s ON s.id = l.server_id
          WHERE l.status = 'active' AND s.deleted_at IS NULL
          ORDER BY l.id DESC
        `);

        if (rawListings.length === 0) {
          rawListings.push(DEMO_LISTING);
        }

        let listings = rawListings.filter((l) => {
          if (!l.is_demo && Number(l.auth_count || 0) < MIN_SELL_MEMBERS) return false;
          if (category && category !== 'All' && l.category !== category) return false;
          if (query) {
            const ql = query.toLowerCase();
            if (!String(l.title || '').toLowerCase().includes(ql) && !String(l.owner || '').toLowerCase().includes(ql)) return false;
          }
          return true;
        });

        if (sort === 'price_asc') listings.sort((a, b) => Number(a.price_per_100) - Number(b.price_per_100));
        else if (sort === 'price_desc') listings.sort((a, b) => Number(b.price_per_100) - Number(a.price_per_100));
        else if (sort === 'stock_desc') listings.sort((a, b) => Number(b.auth_count) - Number(a.auth_count));

        return sendHtml(res, renderPublicMarketPage(cfg, currentUser, { listings, category, sort, query }));
      }

      // Public Marketplace LTC Checkout (/market/checkout/:id)
      const marketCheckoutMatch = pathname.match(/^\/market\/checkout\/(\d+)\/?$/);
      if (marketCheckoutMatch) {
        const lid = Number(marketCheckoutMatch[1]);
        const listing = lid === 0
          ? DEMO_LISTING
          : await db.get(
              `SELECT l.*, s.name AS server_name,
                 (SELECT COUNT(*) FROM members m WHERE m.server = l.guildid AND m.authorized = 1) AS auth_count
               FROM market_listings l
               LEFT JOIN servers s ON s.id = l.server_id
               WHERE l.id = ? AND l.status = 'active' AND s.deleted_at IS NULL`,
              lid
            );
        if (!listing) {
          return sendHtml(res, renderMessagePage(cfg, 'Listing Not Found', 'This marketplace listing is no longer available.', true, '/market'), 404);
        }

        let qty = Number(urlObj.searchParams.get('qty') || 100);
        let errMsg = null;
        let okOrder = null;
        const ltcPriceUsd = await fetchLtcPriceUsd();

        if (req.method === 'POST') {
          const body = await readFormBody(req);
          qty = Math.max(100, Math.floor(Number(body.qty || 100) / 100) * 100);
          const targetGuild = String(body.target_guild_id || '').trim();
          const buyerEmail = String(body.buyer_email || '').trim();
          const txHash = String(body.tx_hash || '').trim().toLowerCase();
          const maxStock = Number(listing.auth_count || 0);
          const dupTx = /^[a-f0-9]{64}$/.test(txHash)
            ? await db.get('SELECT id FROM market_orders WHERE LOWER(tx_hash) = ?', txHash)
            : null;

          if (!verifyCsrf(sess, body)) errMsg = 'Invalid security token. Please refresh and retry.';
          else if (!/^\d{17,20}$/.test(targetGuild)) errMsg = 'Enter a valid 17-20 digit Discord Guild ID.';
          else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) errMsg = 'Enter a valid contact email.';
          else if (!/^[a-f0-9]{64}$/.test(txHash)) errMsg = 'Enter a valid 64-character hexadecimal Litecoin TXID.';
          else if (dupTx) errMsg = `This transaction hash has already been used on Order #${dupTx.id}.`;
          else if (qty > maxStock) errMsg = `Maximum available stock is ${maxStock} authorized members.`;
          else {
            const gross = Number(((qty / 100) * Number(listing.price_per_100)).toFixed(2));
            const fee = Number((gross * PLATFORM_FEE_RATE).toFixed(2));
            const sellerNet = Number((gross - fee).toFixed(2));
            const formExpectedLtc = Number(body.expected_ltc || 0);
            const expectedLtc = ltcPriceUsd && ltcPriceUsd > 1
              ? Number((gross / ltcPriceUsd).toFixed(8))
              : (formExpectedLtc > 0 ? formExpectedLtc : 0);

            const checkRes = await verifyLtcTransaction(txHash, expectedLtc, ADMIN_LTC_ADDRESS);
            if (!checkRes.ok) {
              errMsg = checkRes.error || 'Transaction could not be verified on Litecoin mainnet. Check your TXID and try again.';
            } else if (!checkRes.paidEnough) {
              errMsg = checkRes.reason || `Payment mismatch: received ${Number(checkRes.receivedLtc || 0).toFixed(6)} LTC, expected ${expectedLtc.toFixed(6)} LTC to ${ADMIN_LTC_ADDRESS}.`;
            } else {
              const initialStatus = checkRes.verified ? 'approved' : 'pending';
              await db.run(
                `INSERT INTO market_orders (listing_id, seller, buyer, buyer_email, target_guild_id, quantity, gross_usd, fee_usd, seller_net_usd, tx_hash, expected_ltc, received_ltc, confirmations, status, approved_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${initialStatus === 'approved' ? "datetime('now')" : 'NULL'})`,
                listing.id,
                listing.owner,
                currentUser?.username || 'guest',
                buyerEmail,
                targetGuild,
                qty,
                gross,
                fee,
                sellerNet,
                txHash,
                expectedLtc,
                Number(checkRes.receivedLtc || 0),
                Number(checkRes.confirmations || 0),
                initialStatus
              );
              okOrder = await db.get('SELECT * FROM market_orders WHERE LOWER(tx_hash) = ? ORDER BY id DESC LIMIT 1', txHash);
              if (initialStatus === 'approved' && okOrder) {
                await db.run(
                  'UPDATE users SET market_balance = COALESCE(market_balance, 0) + ? WHERE LOWER(username) = LOWER(?)',
                  sellerNet,
                  listing.owner
                );
                await addAuditLog(listing.owner, 'market', `Order #${okOrder.id} auto-confirmed (${checkRes.confirmations}/${MIN_CONFIRMATIONS} conf) — credited $${sellerNet.toFixed(2)}`);
              } else {
                await addAuditLog(listing.owner, 'market', `New pending order #${okOrder?.id || ''} for ${qty} members ($${gross.toFixed(2)}) — ${Number(checkRes.confirmations || 0)}/${MIN_CONFIRMATIONS} conf`);
              }
            }
          }
        }

        await saveSession(sid, sess);
        return sendHtml(res, renderMarketCheckoutPage(cfg, sess, currentUser, { listing, qty, ltcPriceUsd, errMsg, okOrder }));
      }

      // Public Marketplace Order Status / Auto 3-Confirmation Verifier (/market/order/:id)
      const marketOrderMatch = pathname.match(/^\/market\/order\/(\d+)\/?$/);
      if (marketOrderMatch) {
        const oid = Number(marketOrderMatch[1]);
        let order = await db.get('SELECT * FROM market_orders WHERE id = ?', oid);
        if (!order) {
          return sendHtml(res, renderMessagePage(cfg, 'Order Not Found', 'No matching marketplace order was found.', true, '/market'), 404);
        }
        let verification = null;
        if (order.status === 'pending') {
          verification = await verifyLtcTransaction(order.tx_hash, Number(order.expected_ltc || 0), ADMIN_LTC_ADDRESS);
          if (verification.ok) {
            await db.run(
              'UPDATE market_orders SET received_ltc = ?, confirmations = ? WHERE id = ?',
              Number(verification.receivedLtc || 0),
              Number(verification.confirmations || 0),
              oid
            );
            if (verification.verified) {
              const upd = await db.run("UPDATE market_orders SET status = 'approved', approved_at = datetime('now') WHERE id = ? AND status = 'pending'", oid);
              if (Number(upd?.changes || 0) === 1) {
                await db.run(
                  'UPDATE users SET market_balance = COALESCE(market_balance, 0) + ? WHERE LOWER(username) = LOWER(?)',
                  Number(order.seller_net_usd || 0),
                  order.seller
                );
                await addAuditLog(order.seller, 'market', `Order #${oid} auto-approved (${verification.confirmations}/${MIN_CONFIRMATIONS} conf) — credited $${Number(order.seller_net_usd).toFixed(2)}`);
              }
            }
            order = (await db.get('SELECT * FROM market_orders WHERE id = ?', oid)) || order;
          }
        }
        let botInviteUrl = null;
        let pullJob = null;
        if (order.status === 'approved') {
          const listing = await db.get('SELECT * FROM market_listings WHERE id = ?', order.listing_id);
          if (listing) {
            const srv = await db.get('SELECT * FROM servers WHERE id = ?', listing.server_id);
            if (srv) {
              const botCfg = await resolveServerBotConfig(db, cfg, srv);
              if (botCfg?.clientId) {
                botInviteUrl = `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(botCfg.clientId)}&permissions=268435457&scope=bot%20applications.commands&guild_id=${encodeURIComponent(order.target_guild_id || '')}`;
              }
            }
          }
          if (order.pull_job_id) {
            pullJob = await db.get('SELECT * FROM pull_jobs WHERE id = ?', order.pull_job_id);
          }
        }
        return sendHtml(res, renderMarketOrderStatusPage(cfg, order, verification, { botInviteUrl, pullJob }));
      }

      // Buyer Order Start Live Pull (POST /market/order/:id/pull) — strictly requires approved (3+ conf) order
      const marketOrderPullMatch = pathname.match(/^\/market\/order\/(\d+)\/pull\/?$/);
      if (marketOrderPullMatch && req.method === 'POST') {
        const oid = Number(marketOrderPullMatch[1]);
        const order = await db.get('SELECT * FROM market_orders WHERE id = ?', oid);
        if (!order) return sendJson(res, { ok: false, error: 'Order not found' }, 404);
        if (order.status !== 'approved') return sendJson(res, { ok: false, error: 'Payment not confirmed yet (requires 3 LTC confirmations).' }, 403);
        if (order.pull_job_id) {
          return sendJson(res, { ok: true, job_id: order.pull_job_id, resumed: true });
        }
        const listing = await db.get('SELECT * FROM market_listings WHERE id = ?', order.listing_id);
        const srv = listing ? await db.get('SELECT * FROM servers WHERE id = ? AND deleted_at IS NULL', listing.server_id) : null;
        if (!srv || !srv.guildid) return sendJson(res, { ok: false, error: 'Seller source server unavailable.' }, 400);

        const jobId = `ord_${oid}_${crypto.randomBytes(6).toString('hex')}`;
        const expectedTotal = Math.max(0, Number(order.quantity || 100));
        await db.run(
          `INSERT INTO pull_jobs (id, owner, server_id, processed, restored, skipped, deauthorized, failed, max_guilds, log_json, total, done, aborted, ok, updated_at)
           VALUES (?, ?, ?, 0, 0, 0, 0, 0, 0, '[]', ?, 0, 0, 0, ?)`,
          jobId,
          order.seller,
          srv.id,
          expectedTotal,
          Date.now()
        );
        await db.run('UPDATE market_orders SET pull_job_id = ? WHERE id = ?', jobId, oid);

        runBackground(
          pullServerMembers(cfg, db, srv, {
            targetGuildId: String(order.target_guild_id),
            limit: expectedTotal,
            delaySeconds: 0.25,
            preventDuplicates: true,
            onProgress: async (p) => {
              await db.run(
                'UPDATE pull_jobs SET processed = ?, restored = ?, skipped = ?, deauthorized = ?, failed = ?, max_guilds = ?, log_json = ?, total = ?, done = ?, updated_at = ? WHERE id = ?',
                p.processed, p.restored, p.skipped, p.deauthorized, Number(p.failed || 0), Number(p.maxGuilds || 0),
                JSON.stringify(Array.isArray(p.logs) ? p.logs : []), p.total, p.done ? 1 : 0, Date.now(), jobId
              );
            },
          }).then(async (result) => {
            await db.run(
              'UPDATE pull_jobs SET ok = ?, restored = COALESCE(?, restored), skipped = COALESCE(?, skipped), deauthorized = COALESCE(?, deauthorized), failed = COALESCE(?, failed), max_guilds = COALESCE(?, max_guilds), log_json = COALESCE(?, log_json), total = COALESCE(?, total), error = ?, last_error = ?, done = 1, updated_at = ? WHERE id = ?',
              result.ok ? 1 : 0, result.restored ?? null, result.skipped ?? null, result.deauthorized ?? null,
              result.failed ?? null, result.maxGuilds ?? null, Array.isArray(result.logs) ? JSON.stringify(result.logs) : null,
              result.total ?? null, result.error || null, result.lastError || null, Date.now(), jobId
            );
          }).catch(async (err) => {
            await db.run('UPDATE pull_jobs SET ok = 0, error = ?, done = 1, updated_at = ? WHERE id = ?', err?.message || 'Unexpected pull failure', Date.now(), jobId);
          })
        );
        return sendJson(res, { ok: true, job_id: jobId, total: expectedTotal });
      }

      // Live Order Pull Console Status Poll (GET /api/market/order-pull-status)
      if (pathname === '/api/market/order-pull-status' && req.method === 'GET') {
        const oid = Number(urlObj.searchParams.get('order_id') || 0);
        const jobId = String(urlObj.searchParams.get('job_id') || '');
        const order = await db.get('SELECT id, pull_job_id, status FROM market_orders WHERE id = ?', oid);
        if (!order || order.pull_job_id !== jobId) return sendJson(res, { ok: false, error: 'Order pull job not found' }, 404);
        const job = await db.get('SELECT * FROM pull_jobs WHERE id = ?', jobId);
        if (!job) return sendJson(res, { ok: false, error: 'Pull job not found' }, 404);
        let logs = [];
        try { logs = JSON.parse(job.log_json || '[]'); } catch { logs = []; }
        res.setHeader('Cache-Control', 'no-store');
        return sendJson(res, {
          ok: Boolean(job.ok),
          processed: job.processed,
          restored: job.restored,
          skipped: job.skipped,
          deauthorized: job.deauthorized,
          failed: Number(job.failed || 0),
          max_guilds: Number(job.max_guilds || 0),
          logs,
          total: job.total,
          done: Boolean(job.done),
          error: job.error || job.last_error || null,
        });
      }

      // Auth wall for all Dashboard & Admin routes
      if (!currentUser) {
        return redirect(res, appPath(cfg, '/login/'));
      }

      // Legacy route redirects
      if (pathname === '/dashboard/server/settings/' || pathname === '/dashboard/server/settings') {
        return redirect(res, appPath(cfg, '/dashboard/servers'));
      }
      if (pathname === '/dashboard/server/members/' || pathname === '/dashboard/server/members') {
        return redirect(res, appPath(cfg, '/dashboard/members'));
      }
      if (pathname === '/dashboard/server/blacklist/' || pathname === '/dashboard/server/blacklist') {
        return redirect(res, appPath(cfg, '/dashboard/blacklist'));
      }
      if (pathname === '/dashboard/account/settings/' || pathname === '/dashboard/account/settings') {
        return redirect(res, appPath(cfg, '/dashboard/settings'));
      }

      if (sess.pendingTeamInvite) {
        const rawTok = String(sess.pendingTeamInvite).trim();
        sess.pendingTeamInvite = null;
        if (rawTok) {
          const tokHash = crypto.createHash('sha256').update(rawTok).digest('hex');
          const inv = await db.get('SELECT * FROM team_members WHERE invite_token_hash = ?', tokHash);
          if (inv && inv.owner.toLowerCase() !== currentUser.username.toLowerCase()) {
            await db.run("UPDATE team_members SET member_username = ?, status = 'active' WHERE id = ?", currentUser.username, inv.id);
            await addAuditLog(inv.owner, 'team', `${currentUser.username} accepted staff invite (${inv.role_label})`);
            flash(sess, 'success', `Joined ${inv.owner}'s workspace as ${inv.role_label}!`);
          }
        }
        await saveSession(sid, sess);
      }

      const accessCtx = await getAccessibleServersForUser(db, currentUser.username);
      const ownedUserServers = accessCtx.ownedServers;
      const allUserServers = accessCtx.allServers;
      const activeUserServers = allUserServers.filter((s) => !s.deleted_at);

      // Dedicated Live Pull Console Page (/dashboard/pull/:jobId)
      const pullPageMatch = pathname.match(/^\/dashboard\/pull\/([A-Za-z0-9_-]+)\/?$/);
      if (pullPageMatch) {
        const jobId = pullPageMatch[1];
        const job = await db.get('SELECT * FROM pull_jobs WHERE id = ?', jobId);
        if (!job || (job.owner !== currentUser.username && !isAdminUser(currentUser))) {
          return sendHtml(res, renderMessagePage(cfg, 'Pull Job Not Found', 'No matching live pull job was found for your account.', true, '/dashboard/members'), 404);
        }
        const srv = job.server_id ? await db.get('SELECT name FROM servers WHERE id = ?', job.server_id) : null;
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(
          res,
          renderAppShell(
            cfg,
            currentUser,
            allUserServers,
            null,
            flashes,
            'Live Pull Console',
            'members',
            renderPullJobPageView(cfg, job, srv?.name || '')
          )
        );
      }

      // Seller Sales & Payout Ledger (/dashboard/market/ledger) — strictly read-only, owner-scoped
      if (pathname === '/dashboard/market/ledger' || pathname === '/dashboard/market/ledger/') {
        if (req.method !== 'GET') {
          return sendHtml(res, renderMessagePage(cfg, 'Method Not Allowed', 'Ledger is read-only.', true, '/dashboard/market/ledger'), 405);
        }
        const filterRaw = String(urlObj.searchParams.get('filter') || 'all').toLowerCase();
        const filter = filterRaw === 'sales' || filterRaw === 'payouts' ? filterRaw : 'all';
        const sales = await db.all('SELECT id, quantity, gross_usd, fee_usd, seller_net_usd, tx_hash, status, created_at, approved_at FROM market_orders WHERE LOWER(seller) = LOWER(?) ORDER BY id DESC LIMIT 200', currentUser.username);
        const payouts = await db.all('SELECT id, ltc_address, amount_usd, tx_hash, paid_at FROM market_payouts WHERE LOWER(seller) = LOWER(?) ORDER BY id DESC LIMIT 100', currentUser.username);
        const freshUser = (await db.get('SELECT id, username, email, admin, darkmode, market_balance, ltc_payout_address FROM users WHERE id = ?', currentUser.id)) || currentUser;
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(
          res,
          renderAppShell(
            cfg,
            freshUser,
            allUserServers,
            null,
            flashes,
            'Sales & Payout Ledger',
            'market',
            renderMarketLedgerView(cfg, freshUser, { sales, payouts, filter })
          )
        );
      }

      // Sell Members Dashboard (/dashboard/market)
      if (pathname === '/dashboard/market' || pathname === '/dashboard/market/') {
        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            flash(sess, 'error', 'Invalid security token.');
          } else if ('save_payout_address' in body) {
            const addr = String(body.ltc_payout_address || '').trim();
            if (!isValidLtcAddress(addr)) {
              flash(sess, 'error', 'Enter a valid Litecoin (LTC) address starting with L, M, or ltc1.');
            } else {
              await db.run('UPDATE users SET ltc_payout_address = ? WHERE id = ?', addr, currentUser.id);
              currentUser.ltc_payout_address = addr;
              await addAuditLog(currentUser.username, 'market', 'Updated LTC payout address');
              flash(sess, 'success', 'LTC payout address saved!');
            }
          } else if ('create_listing' in body) {
            const srvId = Number(body.server_id || 0);
            const title = sanitize(body.title);
            const category = sanitize(body.category) || 'Gaming';
            const pricePer100 = Number(Number(body.price_per_100 || 0).toFixed(2));
            const srv = ownedUserServers.find((s) => Number(s.id) === srvId && !s.deleted_at);
            if (!srv || !srv.guildid) {
              flash(sess, 'error', 'Select a valid server you own with a configured Guild ID.');
            } else {
              const cntRow = await db.get('SELECT COUNT(*) AS c FROM members WHERE server = ? AND authorized = 1', String(srv.guildid));
              const authCount = Number(cntRow?.c || 0);
              if (authCount < MIN_SELL_MEMBERS) {
                flash(sess, 'error', `Minimum ${MIN_SELL_MEMBERS} authorized members required to sell. "${srv.name}" currently has ${authCount}.`);
              } else if (!title || title.length < 4) {
                flash(sess, 'error', 'Enter a descriptive product title (at least 4 characters).');
              } else if (!Number.isFinite(pricePer100) || pricePer100 < 0.1 || pricePer100 > 500) {
                flash(sess, 'error', 'Price per 100 members must be between $0.10 and $500.00.');
              } else {
                await db.run(
                  `INSERT INTO market_listings (owner, server_id, guildid, title, category, price_per_100, min_qty, status)
                   VALUES (?, ?, ?, ?, ?, ?, 100, 'active')`,
                  currentUser.username,
                  srv.id,
                  String(srv.guildid),
                  title.slice(0, 90),
                  category,
                  pricePer100
                );
                await addAuditLog(currentUser.username, 'market', `Created listing "${title}" at $${pricePer100.toFixed(2)}/100`);
                flash(sess, 'success', 'Listing published to the marketplace!');
              }
            }
          } else if ('toggle_listing' in body) {
            const lid = Number(body.toggle_listing || 0);
            const row = await db.get('SELECT * FROM market_listings WHERE id = ? AND owner = ?', lid, currentUser.username);
            if (row) {
              const nextStatus = row.status === 'active' ? 'paused' : 'active';
              await db.run('UPDATE market_listings SET status = ? WHERE id = ?', nextStatus, lid);
              flash(sess, 'success', `Listing ${nextStatus}.`);
            }
          } else if ('delete_listing' in body) {
            const lid = Number(body.delete_listing || 0);
            await db.run('DELETE FROM market_listings WHERE id = ? AND owner = ?', lid, currentUser.username);
            flash(sess, 'success', 'Listing removed.');
          }
          await saveSession(sid, sess);
          return redirect(res, appPath(cfg, '/dashboard/market'));
        }

        const sellerServers = await Promise.all(
          ownedUserServers
            .filter((s) => !s.deleted_at)
            .map(async (s) => {
              const cnt = s.guildid
                ? await db.get('SELECT COUNT(*) AS c FROM members WHERE server = ? AND authorized = 1', String(s.guildid))
                : { c: 0 };
              return { ...s, auth_count: Number(cnt?.c || 0) };
            })
        );
        const listings = await db.all(
          `SELECT l.*, s.name AS server_name,
             (SELECT COUNT(*) FROM members m WHERE m.server = l.guildid AND m.authorized = 1) AS auth_count
           FROM market_listings l
           LEFT JOIN servers s ON s.id = l.server_id
           WHERE l.owner = ?
           ORDER BY l.id DESC`,
          currentUser.username
        );
        const sales = await db.all('SELECT * FROM market_orders WHERE seller = ? ORDER BY id DESC LIMIT 30', currentUser.username);
        const payouts = await db.all('SELECT * FROM market_payouts WHERE seller = ? ORDER BY id DESC LIMIT 20', currentUser.username);
        const freshUser = (await db.get('SELECT * FROM users WHERE id = ?', currentUser.id)) || currentUser;
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(
          res,
          renderAppShell(
            cfg,
            freshUser,
            allUserServers,
            null,
            flashes,
            'Sell Members',
            'market',
            renderSellerMarketView(cfg, sess, freshUser, { servers: sellerServers, listings, sales, payouts })
          )
        );
      }

      // 1. Dashboard Overview (/dashboard)
      if (pathname === '/dashboard' || pathname === '/dashboard/') {
        const selectedServerId = urlObj.searchParams.get('server') || '';
        const daysParam = Number(urlObj.searchParams.get('days') || '30');
        const rangeDays = [7, 30, 90].includes(daysParam) ? daysParam : 30;

        const targetServers = selectedServerId
          ? activeUserServers.filter((s) => String(s.id) === String(selectedServerId))
          : activeUserServers;
        const guildIds = targetServers.map((s) => s.guildid).filter(Boolean).map(String);

        const botsCount = (await db.get('SELECT COUNT(*) AS cnt FROM bots WHERE owner = ?', currentUser.username)).cnt + (cfg.botToken ? 1 : 0);
        const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 19).replace('T', ' ');

        const ownerScopeList = [...new Set([currentUser.username, ...targetServers.map((s) => s.owner)])];
        const ownerPh = ownerScopeList.map(() => '?').join(',');
        const recovered = (
          await db.get(`SELECT COALESCE(SUM(count_value), 0) AS s FROM audit_logs WHERE owner IN (${ownerPh}) AND event_type = 'pull' AND created_at >= ?`, ...ownerScopeList, weekAgo)
        ).s;
        const backups = (
          await db.get(`SELECT COUNT(*) AS cnt FROM audit_logs WHERE owner IN (${ownerPh}) AND event_type = 'backup' AND created_at >= ?`, ...ownerScopeList, weekAgo)
        ).cnt;
        const threatsWeek = (
          await db.get(`SELECT COUNT(*) AS cnt FROM audit_logs WHERE owner IN (${ownerPh}) AND event_type IN ('vpn_blocked','blacklist_blocked') AND created_at >= ?`, ...ownerScopeList, weekAgo)
        ).cnt;
        const threatsTotal = (
          await db.get(`SELECT COUNT(*) AS cnt FROM audit_logs WHERE owner IN (${ownerPh}) AND event_type IN ('vpn_blocked','blacklist_blocked')`, ...ownerScopeList)
        ).cnt;
        const recentPulls = await db.all(
          `SELECT summary, guildid, count_value, created_at FROM audit_logs WHERE owner IN (${ownerPh}) AND event_type = 'pull' ORDER BY id DESC LIMIT 6`,
          ...ownerScopeList
        );

        const chart = await buildChartSeries(db, guildIds, rangeDays);
        let locations = [];
        if (guildIds.length > 0 && chart.total > 0) {
          const ph = guildIds.map(() => '?').join(',');
          const locRows = await db.all(
            `SELECT COALESCE(NULLIF(country,''), 'Unknown') AS country, COUNT(*) AS cnt FROM members WHERE server IN (${ph}) GROUP BY country ORDER BY cnt DESC LIMIT 6`,
            ...guildIds
          );
          locations = locRows.map((r) => ({
            country: r.country,
            count: r.cnt,
            pct: ((r.cnt / chart.total) * 100).toFixed(2),
          }));
        }

        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        const emailStatus = await getPublicEmailStatus(cfg);
        const bodyHtml = renderDashboardView(cfg, {
          servers: allUserServers,
          selectedServerId,
          weekStats: { recovered, backups, threatsWeek, threatsTotal },
          counts: { bots: botsCount, servers: targetServers.length, members: chart.total },
          rangeDays,
          chartSeries: chart.series,
          totalMembers: chart.total,
          deltaMembers: chart.delta,
          locations,
          recentPulls,
          emailStatus,
        });
        return sendHtml(res, renderAppShell(cfg, currentUser, allUserServers, null, flashes, 'Dashboard', 'dashboard', bodyHtml));
      }

      // 2. Members (/dashboard/members and /dashboard/members/:id)
      if (pathname === '/dashboard/members' || pathname === '/dashboard/members/' || pathname.startsWith('/dashboard/members/')) {
        const seg = pathname.replace(/^\/dashboard\/members\/?/, '').split('/')[0];
        const selectedServer = seg
          ? activeUserServers.find((s) => String(s.id) === seg)
          : activeUserServers[0] || null;

        if (req.method === 'POST' && selectedServer) {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            flash(sess, 'error', 'Invalid security token.');
          } else if ('delete_unauthorized' in body && selectedServer.guildid) {
            if (!hasServerPerm(selectedServer, 'can_manage_settings')) flash(sess, 'error', 'Permission denied: Manage Settings required.');
            else {
              const del = await db.run('DELETE FROM members WHERE server = ? AND authorized = 0', String(selectedServer.guildid));
              flash(sess, 'success', `Removed ${del.changes} deauthorized member(s).`);
            }
          } else if ('deleteuser' in body && selectedServer.guildid) {
            if (!hasServerPerm(selectedServer, 'can_manage_settings')) flash(sess, 'error', 'Permission denied: Manage Settings required.');
            else {
              const del = await db.run('DELETE FROM members WHERE userid = ? AND server = ?', String(body.deleteuser), String(selectedServer.guildid));
              flash(sess, del.changes > 0 ? 'success' : 'error', del.changes > 0 ? 'Member removed.' : 'Member not found.');
            }
          } else if ('banuser' in body && selectedServer.guildid) {
            if (!hasServerPerm(selectedServer, 'can_ban')) flash(sess, 'error', 'Permission denied: Ban/Blacklist permission required.');
            else {
              const uid = String(body.banuser).trim();
              const m = await db.get('SELECT ip FROM members WHERE userid = ? AND server = ?', uid, String(selectedServer.guildid));
              if (m) {
                await db.run('INSERT INTO blacklist ("user", ip, server, reason) VALUES (?, ?, ?, ?)', uid, m.ip || '0.0.0.0', String(selectedServer.guildid), 'Blacklisted from Members');
                await db.run('DELETE FROM members WHERE userid = ? AND server = ?', uid, String(selectedServer.guildid));
                flash(sess, 'success', `Blacklisted ${uid}.`);
              }
            }
          } else if ('pull_single' in body) {
            if (!hasServerPerm(selectedServer, 'can_pull')) flash(sess, 'error', 'Permission denied: Pull permission required.');
            else {
              const resPull = await pullServerMembers(cfg, db, selectedServer, String(body.pull_single).trim());
              flash(sess, resPull.ok && resPull.restored > 0 ? 'success' : 'error', resPull.ok && resPull.restored > 0 ? 'Member restored to guild!' : (resPull.error || resPull.lastError || 'Could not restore member (marked deauthorized if revoked).'));
            }
          } else if ('transfer_members' in body && selectedServer.guildid) {
            if (!hasServerPerm(selectedServer, 'can_manage_settings')) flash(sess, 'error', 'Permission denied.');
            else {
              const targetSrv = ownedUserServers.find((s) => !s.deleted_at && String(s.id) === String(body.target_server_id));
              if (!targetSrv || !targetSrv.guildid) {
                flash(sess, 'error', 'Target server must have a Guild ID configured.');
              } else {
                const srcMembers = await db.all('SELECT * FROM members WHERE server = ?', String(selectedServer.guildid));
                let copied = 0;
                const insertSql =
                  `INSERT INTO members (userid, access_token, refresh_token, server, ip, discord_username, discord_avatar, email, country, device_hash, user_agent, nitro_type, authorized, verified_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                   ON CONFLICT(userid, server) DO NOTHING`;
                for (const m of srcMembers) {
                  const info = await db.run(insertSql, m.userid, m.access_token, m.refresh_token, String(targetSrv.guildid), m.ip, m.discord_username, m.discord_avatar, m.email, m.country, m.device_hash, m.user_agent, m.nitro_type, m.authorized, m.verified_at);
                  if (info.changes > 0) copied++;
                }
                flash(sess, 'success', `Transferred ${copied} member record(s) to ${targetSrv.name}.`);
              }
            }
          }
          await saveSession(sid, sess);
          return redirect(res, appPath(cfg, `/dashboard/members/${selectedServer.id}`));
        }

        let members = [];
        let stats = { pullable: 0, deauthorized: 0, total: 0 };
        let botHealth = { healthy: false, headline: 'No bot configured.', detail: 'Add a Discord Bot in Dashboard -> Bots or .env.', clientId: '' };
        const q = String(urlObj.searchParams.get('q') || '').trim();
        const filterStatus = urlObj.searchParams.get('status') || '';

        if (selectedServer) {
          const gid = String(selectedServer.guildid || '');
          if (gid) {
            stats.pullable = (await db.get('SELECT COUNT(*) AS cnt FROM members WHERE server = ? AND authorized = 1', gid)).cnt;
            stats.deauthorized = (await db.get('SELECT COUNT(*) AS cnt FROM members WHERE server = ? AND authorized = 0', gid)).cnt;
            stats.total = stats.pullable + stats.deauthorized;

            let sql = 'SELECT * FROM members WHERE server = ?';
            const params = [gid];
            if (filterStatus === 'deauthorized') sql += ' AND authorized = 0';
            if (q) {
              sql += ' AND (LOWER(userid) LIKE LOWER(?) OR LOWER(COALESCE(discord_username,\'\')) LIKE LOWER(?) OR LOWER(COALESCE(ip,\'\')) LIKE LOWER(?) OR LOWER(COALESCE(email,\'\')) LIKE LOWER(?))';
              const like = `%${q}%`;
              params.push(like, like, like, like);
            }
            sql += ' ORDER BY id DESC LIMIT 500';
            members = await db.all(sql, ...params);
          }

          const botCfg = await resolveServerBotConfig(db, cfg, selectedServer);
          botHealth.clientId = botCfg.clientId;
          if (!botCfg.botToken) {
            botHealth = { healthy: false, status: 'unconfigured', clientId: botCfg.clientId, headline: 'No bot connected yet.', detail: 'Assign or create a Discord bot to verify & pull members.' };
          } else {
            const val = await validateBotCredentials(botCfg.botToken, botCfg.clientId);
            if (!val.valid) {
              const isRejected = val.status === 'invalid' || val.status === 'mismatch';
              botHealth = {
                healthy: false,
                status: isRejected ? 'invalid' : 'not_in_guild',
                clientId: botCfg.clientId,
                headline: isRejected
                  ? 'Your bot token is invalid. Your bot may have been reset or banned.'
                  : 'Could not verify Discord bot connection right now.',
                detail: val.error,
              };
            } else if (!selectedServer.guildid) {
              botHealth = { healthy: false, status: 'unconfigured', clientId: botCfg.clientId, headline: 'Guild ID not configured.', detail: 'Set the Discord Guild ID in Servers -> Settings.' };
            } else {
              const gCheck = await checkBotInGuild(botCfg.botToken, selectedServer.guildid);
              if (!gCheck.inGuild) {
                botHealth = { healthy: false, status: 'not_in_guild', clientId: botCfg.clientId, headline: `Bot "${val.username}" is not inside guild ${selectedServer.guildid}.`, detail: gCheck.error };
              } else {
                botHealth = { healthy: true, status: 'healthy', clientId: botCfg.clientId, botUsername: val.username, guildName: gCheck.guildName };
              }
            }
          }
        }

        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        const bodyHtml = renderMembersView(cfg, sess, {
          servers: allUserServers,
          selectedServer,
          otherServers: ownedUserServers.filter((s) => !s.deleted_at && (!selectedServer || s.id !== selectedServer.id)),
          members,
          stats,
          botHealth,
          query: q,
          filterStatus,
          perms: selectedServer?._teamPerms,
        });
        return sendHtml(res, renderAppShell(cfg, currentUser, allUserServers, selectedServer, flashes, 'Members', selectedServer ? 'members-' + selectedServer.id : 'members', bodyHtml));
      }

      // 3a. Create Server 4-Step Wizard (/dashboard/servers/create)
      if (pathname === '/dashboard/servers/create' || pathname === '/dashboard/servers/create/') {
        const userBots = await db.all("SELECT * FROM bots WHERE owner = ? AND status = 'valid' ORDER BY id DESC", currentUser.username);
        const wizardBots = [...userBots];
        if (cfg.botToken && cfg.clientId && wizardBots.length === 0) {
          wizardBots.push({ id: 0, name: `${cfg.appName} Default (.env)`, client_id: cfg.clientId, bot_username: 'Default Bot', bot_token: cfg.botToken });
        }

        if (!sess.srvDraft) sess.srvDraft = {};
        if (urlObj.searchParams.get('bot_id')) sess.srvDraft.bot_id = urlObj.searchParams.get('bot_id');

        let step = Number(urlObj.searchParams.get('step') || '1');
        if (step < 1 || step > 4) step = 1;
        let errMsg = null;

        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            errMsg = 'Invalid security token. Please try again.';
          } else {
            const postStep = Number(body.wizard_step || step);
            if (postStep === 1) {
              sess.srvDraft.bot_id = body.bot_id === '0' ? '0' : String(Number(body.bot_id));
              await saveSession(sid, sess);
              return redirect(res, appPath(cfg, '/dashboard/servers/create?step=2'));
            }
            if (postStep === 2) {
              const gid = String(body.guildid || '').trim();
              const giveRole = body.give_role === '1';
              const rid = giveRole ? String(body.roleid || '').trim() : '';
              if (!/^\d{17,20}$/.test(gid)) {
                errMsg = 'Please select a valid Discord server or enter a 17-20 digit Guild ID.';
                step = 2;
              } else if (await db.get('SELECT id FROM servers WHERE guildid = ? AND deleted_at IS NULL', gid)) {
                errMsg = 'An active verification server already exists for that Discord Guild ID.';
                step = 2;
              } else {
                sess.srvDraft.guildid = gid;
                sess.srvDraft.roleid = /^\d{17,20}$/.test(rid) ? rid : null;
                await saveSession(sid, sess);
                return redirect(res, appPath(cfg, '/dashboard/servers/create?step=3'));
              }
            }
            if (postStep === 3) {
              const slug = sanitize(body.slug) || '';
              if (!/^[A-Za-z0-9_-]{2,32}$/.test(slug)) {
                errMsg = 'Verification URL slug must be 2-32 characters (letters, numbers, - or _).';
                step = 3;
              } else if (await db.get('SELECT id FROM servers WHERE name = ? AND deleted_at IS NULL', slug)) {
                errMsg = `The link "/v/${slug}" is already taken. Please pick another URL.`;
                step = 3;
              } else {
                const chosenBot = wizardBots.find((b) => String(b.id) === String(sess.srvDraft.bot_id || '')) || wizardBots[0];
                let picUrl = '/assets/default-avatar.svg';
                if (chosenBot?.bot_token && sess.srvDraft.guildid) {
                  const gInfo = await checkBotInGuild(chosenBot.bot_token, sess.srvDraft.guildid);
                  if (gInfo.iconUrl) picUrl = gInfo.iconUrl;
                }
                const dbBotId = chosenBot && chosenBot.id > 0 ? chosenBot.id : null;
                const ins = await db.run(
                  'INSERT INTO servers (owner, name, guildid, roleid, pic, bot_id) VALUES (?, ?, ?, ?, ?, ?)',
                  currentUser.username, slug, sess.srvDraft.guildid, sess.srvDraft.roleid || null, picUrl, dbBotId
                );
                sess.srvDraft.createdId = Number(ins.lastInsertRowid);
                await saveSession(sid, sess);
                return redirect(res, appPath(cfg, '/dashboard/servers/create?step=4'));
              }
            }
          }
        }

        let guilds = [];
        let roles = [];
        if (step === 2) {
          const chosenBot = wizardBots.find((b) => String(b.id) === String(sess.srvDraft.bot_id || '')) || wizardBots[0];
          if (!chosenBot) return redirect(res, appPath(cfg, '/dashboard/servers/create?step=1'));
          const gRes = await fetchBotGuilds(chosenBot.bot_token);
          if (gRes.ok) guilds = gRes.guilds;
          else errMsg = errMsg || gRes.error;
          const targetGid = sess.srvDraft.guildid || guilds[0]?.id;
          if (targetGid) {
            const rRes = await fetchGuildRoles(chosenBot.bot_token, targetGid);
            if (rRes.ok) roles = rRes.roles;
          }
        }

        let createdServer = null;
        if (step === 4 && sess.srvDraft.createdId) {
          createdServer = await db.get('SELECT * FROM servers WHERE id = ? AND owner = ?', sess.srvDraft.createdId, currentUser.username);
        }

        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(
          res,
          renderAppShell(
            cfg,
            currentUser,
            allUserServers,
            null,
            flashes,
            'Create Server',
            'servers',
            renderCreateServerWizard(cfg, sess, { step, bots: wizardBots, draft: sess.srvDraft, guilds, roles, createdServer, errMsg })
          )
        );
      }

      // 3. Servers (/dashboard/servers)
      if (pathname === '/dashboard/servers' || pathname === '/dashboard/servers/') {
        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            flash(sess, 'error', 'Invalid security token.');
          } else if ('create_server' in body) {
            const name = sanitize(body.appname) || '';
            const guildid = String(body.guildid || '').trim();
            const roleid = String(body.roleid || '').trim();
            const botId = body.bot_id ? Number(body.bot_id) : null;
            if (!/^[A-Za-z0-9_-]{2,32}$/.test(name)) flash(sess, 'error', 'Invalid slug name (2-32 alphanumeric/-/_).');
            else if (!/^\d{17,20}$/.test(guildid)) flash(sess, 'error', 'Guild ID must be a 17-20 digit Discord snowflake.');
            else if (roleid && !/^\d{17,20}$/.test(roleid)) flash(sess, 'error', 'Role ID must be 17-20 digits.');
            else if (await db.get('SELECT id FROM servers WHERE owner = ? AND name = ?', currentUser.username, name)) flash(sess, 'error', 'You already own a server with that name.');
            else if (await db.get('SELECT id FROM servers WHERE guildid = ? AND deleted_at IS NULL', guildid)) flash(sess, 'error', 'Another active server already registered that Guild ID.');
            else {
              await db.run('INSERT INTO servers (owner, name, guildid, roleid, bot_id) VALUES (?, ?, ?, ?, ?)', currentUser.username, name, guildid, roleid || null, botId);
              flash(sess, 'success', `Server "${name}" created!`);
            }
          } else if ('updatesettings' in body) {
            const id = Number(body.server_id);
            const srv = await db.get('SELECT * FROM servers WHERE id = ? AND owner = ?', id, currentUser.username);
            if (srv) {
              const name = sanitize(body.name) || srv.name;
              const guildid = String(body.serv || '').trim();
              const roleid = String(body.rol || '').trim();
              const pic = String(body.ico || '/assets/default-avatar.svg').trim() || '/assets/default-avatar.svg';
              const redir = String(body.redirect || '').trim();
              const wh = String(body.wh || '').trim();
              const vpn = body.vpncheck === '1' ? 1 : 0;
              const cat = sanitize(body.category) || null;
              const customEmoji = String(body.custom_emoji || '🛡️').trim().slice(0, 64) || '🛡️';
              const botId = body.bot_id ? Number(body.bot_id) : null;

              if (!/^[A-Za-z0-9_-]{2,32}$/.test(name)) flash(sess, 'error', 'Invalid slug name.');
              else if (await db.get('SELECT id FROM servers WHERE name = ? AND id != ? AND deleted_at IS NULL', name, id)) flash(sess, 'error', 'That verify URL slug is already taken.');
              else if (!/^\d{17,20}$/.test(guildid)) flash(sess, 'error', 'Invalid Guild ID.');
              else if (roleid && !/^\d{17,20}$/.test(roleid)) flash(sess, 'error', 'Invalid Role ID.');
              else if (redir && !isValidHttpUrl(redir)) flash(sess, 'error', 'Invalid Redirect URL.');
              else if (wh && !isValidHttpUrl(wh)) flash(sess, 'error', 'Invalid Webhook URL.');
              else {
                await db.run(
                  'UPDATE servers SET name = ?, guildid = ?, roleid = ?, pic = ?, redirecturl = ?, webhook = ?, vpncheck = ?, category = ?, custom_emoji = ?, bot_id = ? WHERE id = ? AND owner = ?',
                  name, guildid, roleid || null, pic, redir || null, wh || null, vpn, cat, customEmoji, botId, id, currentUser.username
                );
                if (srv.guildid && srv.guildid !== guildid) {
                  await db.run('UPDATE members SET server = ? WHERE server = ?', guildid, String(srv.guildid));
                  await db.run('UPDATE blacklist SET server = ? WHERE server = ?', guildid, String(srv.guildid));
                }
                flash(sess, 'success', `Updated settings for "${name}".`);
              }
            }
          } else if ('clone_server' in body) {
            const src = await db.get('SELECT * FROM servers WHERE id = ? AND owner = ?', Number(body.source_id), currentUser.username);
            const newName = sanitize(body.new_name) || '';
            if (!src || !/^[A-Za-z0-9_-]{2,32}$/.test(newName)) flash(sess, 'error', 'Invalid clone name.');
            else if (await db.get('SELECT id FROM servers WHERE name = ? AND deleted_at IS NULL', newName)) flash(sess, 'error', 'Server slug already exists.');
            else {
              const botId = body.bot_id ? Number(body.bot_id) : src.bot_id;
              await db.run(
                'INSERT INTO servers (owner, name, guildid, roleid, redirecturl, pic, vpncheck, webhook, bot_id, category) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                currentUser.username, newName, src.guildid, src.roleid, src.redirecturl, src.pic, src.vpncheck, src.webhook, botId, src.category
              );
              flash(sess, 'success', `Cloned settings into "${newName}".`);
            }
          } else if ('set_category' in body) {
            await db.run('UPDATE servers SET category = ? WHERE id = ? AND owner = ?', sanitize(body.category), Number(body.server_id), currentUser.username);
            flash(sess, 'success', 'Server category updated.');
          } else if ('delete_server_id' in body) {
            const delSrv = await db.get('SELECT * FROM servers WHERE id = ? AND owner = ?', Number(body.delete_server_id), currentUser.username);
            await db.run("UPDATE servers SET deleted_at = datetime('now') WHERE id = ? AND owner = ?", Number(body.delete_server_id), currentUser.username);
            if (delSrv?.deletion_alert && (await getPublicEmailStatus(cfg)).configured) {
              runBackground(
                sendSecurityAlertEmail(cfg, {
                  to: currentUser.email,
                  username: currentUser.username,
                  eventTitle: `Server Deleted: ${delSrv.name}`,
                  eventDetail: `Your server "${delSrv.display_name || delSrv.name}" (Guild ${delSrv.guildid || 'unlinked'}) was moved to Deleted Servers.`,
                  ip: getClientIp(req, cfg.useCloudflare),
                  settingsUrl: `${cfg.appUrl}/dashboard/servers?deleted=1`,
                })
              );
            }
            flash(sess, 'success', 'Server moved to Deleted.');
          } else if ('restore_server' in body) {
            await db.run('UPDATE servers SET deleted_at = NULL WHERE id = ? AND owner = ?', Number(body.restore_server), currentUser.username);
            flash(sess, 'success', 'Server restored!');
          }
          await saveSession(sid, sess);
          return redirect(res, appPath(cfg, '/dashboard/servers'));
        }

        const bots = await db.all('SELECT * FROM bots WHERE owner = ? ORDER BY id DESC', currentUser.username);
        const showDeleted = urlObj.searchParams.get('deleted') === '1';
        const selectedCategory = urlObj.searchParams.get('category') || '';
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(res, renderAppShell(cfg, currentUser, allUserServers, null, flashes, 'Servers', 'servers', renderServersView(cfg, sess, { servers: allUserServers, bots, showDeleted, selectedCategory })));
      }

      // 3b. Per-Server 6-Tab Settings (/dashboard/servers/:id/settings)
      const srvSettingsMatch = pathname.match(/^\/dashboard\/servers\/(\d+)\/settings\/?$/);
      if (srvSettingsMatch) {
        const sidNum = Number(srvSettingsMatch[1]);
        const srv = activeUserServers.find((s) => Number(s.id) === sidNum);
        if (!srv) {
          flash(sess, 'error', 'Server not found.');
          await saveSession(sid, sess);
          return redirect(res, appPath(cfg, '/dashboard/servers'));
        }
        if (!hasServerPerm(srv, 'can_manage_settings')) {
          flash(sess, 'error', 'Permission denied: your team role cannot modify server settings.');
          await saveSession(sid, sess);
          return redirect(res, appPath(cfg, `/dashboard/members/${srv.id}`));
        }

        const activeTab = urlObj.searchParams.get('tab') || 'general';

        if (req.method === 'POST') {
          const body = await readFormBody(req);
          const nextTab = String(body.active_tab || activeTab || 'general');
          if (!verifyCsrf(sess, body)) {
            flash(sess, 'error', 'Invalid security token.');
          } else if ('save_general' in body) {
            const name = sanitize(body.name) || srv.name;
            const displayName = sanitize(body.display_name) || name;
            const guildid = String(body.guildid || '').trim();
            const roleid = String(body.roleid || '').trim();
            const verifyAction = body.verify_action === 'remove' ? 'remove' : 'give';
            const botId = body.bot_id ? Number(body.bot_id) : null;

            if (!/^[A-Za-z0-9_-]{2,32}$/.test(name)) flash(sess, 'error', 'Verification slug must be 2-32 chars (letters, numbers, - or _).');
            else if (await db.get('SELECT id FROM servers WHERE name = ? AND id != ? AND deleted_at IS NULL', name, sidNum)) flash(sess, 'error', 'That verify URL slug is already taken.');
            else if (!/^\d{17,20}$/.test(guildid)) flash(sess, 'error', 'Please enter a valid 17-20 digit Discord Guild ID.');
            else if (roleid && !/^\d{17,20}$/.test(roleid)) flash(sess, 'error', 'Invalid Verified Role ID.');
            else {
              await db.run(
                'UPDATE servers SET name = ?, display_name = ?, guildid = ?, roleid = ?, verify_action = ?, bot_id = ? WHERE id = ?',
                name, displayName, guildid, roleid || null, verifyAction, botId, sidNum
              );
              if (srv.guildid && srv.guildid !== guildid) {
                await db.run('UPDATE members SET server = ? WHERE server = ?', guildid, String(srv.guildid));
                await db.run('UPDATE blacklist SET server = ? WHERE server = ?', guildid, String(srv.guildid));
              }
              flash(sess, 'success', 'General settings saved!');
            }
          } else if ('save_customize' in body) {
            const displayName = sanitize(body.display_name) || srv.name;
            const verifyBio = sanitize(body.verify_bio) || null;
            const pic = String(body.pic || '/assets/default-avatar.svg').trim() || '/assets/default-avatar.svg';
            const bannerUrl = String(body.banner_url || '').trim();
            const buttonText = sanitize(body.button_text) || 'Verify with Discord';
            const accentColor = /^#[0-9a-fA-F]{6}$/.test(String(body.accent_color || '')) ? body.accent_color : '#4f46e5';
            const parsedSocials = String(body.social_links || '')
              .split(/\r?\n/)
              .map((line) => {
                const idx = line.indexOf('|');
                if (idx <= 0) return null;
                const label = line.slice(0, idx).trim();
                const url = line.slice(idx + 1).trim();
                return label && isValidHttpUrl(url) ? { label: label.slice(0, 32), url } : null;
              })
              .filter(Boolean)
              .slice(0, 6);

            if (bannerUrl && !isValidHttpUrl(bannerUrl)) flash(sess, 'error', 'Banner background must be a valid HTTP/HTTPS URL.');
            else {
              await db.run(
                'UPDATE servers SET display_name = ?, verify_bio = ?, pic = ?, banner_url = ?, button_text = ?, accent_color = ?, social_links_json = ? WHERE id = ?',
                displayName,
                verifyBio,
                pic,
                bannerUrl || null,
                buttonText,
                accentColor,
                parsedSocials.length ? JSON.stringify(parsedSocials) : null,
                sidNum
              );
              flash(sess, 'success', 'Verification page appearance published!');
            }
          } else if ('save_security' in body) {
            const ageDays = Math.max(0, Math.min(3650, Math.floor(Number(body.min_account_age_days) || 0)));
            const vPass = String(body.verify_password || '').trim().slice(0, 128) || null;
            await db.run(
              `UPDATE servers SET
                 min_account_age_days = ?, require_captcha = ?, close_on_complete = ?,
                 collect_email = ?, verify_password = ?,
                 vpncheck = ?, block_mobile = ?, remove_unauth_role = ?,
                 kick_deauthorized = ?, block_scammers = ?, alt_detect = ?, no_role_alts = ?
               WHERE id = ?`,
              ageDays,
              body.require_captcha ? 1 : 0,
              body.close_on_complete ? 1 : 0,
              body.collect_email ? 1 : 0,
              vPass,
              body.vpncheck ? 1 : 0,
              body.block_mobile ? 1 : 0,
              body.remove_unauth_role ? 1 : 0,
              body.kick_deauthorized ? 1 : 0,
              body.block_scammers ? 1 : 0,
              body.alt_detect ? 1 : 0,
              body.no_role_alts ? 1 : 0,
              sidNum
            );
            flash(sess, 'success', 'Security settings updated!');
          } else if ('save_firewall' in body) {
            const fwMode = ['off', 'block', 'allow'].includes(body.firewall_mode) ? body.firewall_mode : 'off';
            const fwCountries = String(body.firewall_countries || '').trim().slice(0, 500);
            await db.run('UPDATE servers SET firewall_mode = ?, firewall_countries = ? WHERE id = ?', fwMode, fwCountries, sidNum);
            flash(sess, 'success', 'Geo-firewall rules saved!');
          } else if ('fw_add_rule' in body) {
            const u = sanitize(body.fw_user) || '0';
            const ipAddr = String(body.fw_ip || '').trim() || '0';
            const ctry = sanitize(body.fw_country) || null;
            const reason = sanitize(body.fw_reason) || 'Firewall rule';
            if (!srv.guildid) flash(sess, 'error', 'Configure Guild ID in General tab first.');
            else if (u === '0' && ipAddr === '0' && !ctry) flash(sess, 'error', 'Provide a Discord User ID, IP Address, or Country.');
            else {
              await db.run('INSERT INTO blacklist ("user", ip, server, reason, country) VALUES (?, ?, ?, ?, ?)', u, ipAddr, String(srv.guildid), reason, ctry);
              flash(sess, 'success', 'Blacklist rule added!');
            }
          } else if ('fw_del_rule' in body) {
            if (srv.guildid) {
              await db.run('DELETE FROM blacklist WHERE id = ? AND server = ?', Number(body.fw_del_rule), String(srv.guildid));
              flash(sess, 'success', 'Rule removed.');
            }
          } else if ('save_messages' in body) {
            const pTitle = sanitize(body.verify_panel_title) || null;
            const pDesc = String(body.verify_panel_desc || '').trim().slice(0, 2000) || null;
            const pCol = /^#[0-9a-fA-F]{6}$/.test(String(body.verify_panel_color || '')) ? body.verify_panel_color : '#4f46e5';
            const cEmoji = String(body.custom_emoji || '🛡️').trim().slice(0, 64) || '🛡️';
            const logTpl = String(body.verify_log_template || '').trim().slice(0, 500) || null;
            await db.run(
              'UPDATE servers SET verify_panel_title = ?, verify_panel_desc = ?, verify_panel_color = ?, custom_emoji = ?, verify_log_template = ? WHERE id = ?',
              pTitle, pDesc, pCol, cEmoji, logTpl, sidNum
            );
            flash(sess, 'success', 'Message templates saved!');
          } else if ('send_verify_panel' in body) {
            const botCfg = await resolveServerBotConfig(db, cfg, srv);
            const chId = String(body.panel_channel_id || '').trim();
            const pTitle = sanitize(body.verify_panel_title) || `Verify in ${srv.display_name || srv.name}`;
            const pDesc = String(body.verify_panel_desc || '').trim().slice(0, 2000) || 'Click the Verify button below to verify your account.';
            const pCol = /^#[0-9a-fA-F]{6}$/.test(String(body.verify_panel_color || '')) ? body.verify_panel_color : '#4f46e5';
            const cEmoji = String(body.custom_emoji || '🛡️').trim().slice(0, 64) || '🛡️';
            const logTpl = String(body.verify_log_template || '').trim().slice(0, 500) || null;
            await db.run(
              'UPDATE servers SET verify_panel_title = ?, verify_panel_desc = ?, verify_panel_color = ?, custom_emoji = ?, verify_log_template = ? WHERE id = ?',
              pTitle, pDesc, pCol, cEmoji, logTpl, sidNum
            );

            if (!botCfg.botToken) {
              flash(sess, 'error', 'No Discord bot token configured for this server. Assign a bot first in Dashboard → Bots.');
            } else if (!/^\d{17,20}$/.test(chId)) {
              flash(sess, 'error', 'Select a valid Discord target channel first.');
            } else {
              const reqProto = String(req.headers['x-forwarded-proto'] || (String(cfg.appUrl).startsWith('https://') ? 'https' : 'http')).split(',')[0].trim();
              const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
              const publicOrigin = (cfg.appUrl && !/localhost|127\.0\.0\.1/i.test(cfg.appUrl))
                ? cfg.appUrl.replace(/\/+$/, '')
                : (reqHost ? `${reqProto}://${reqHost}` : cfg.appUrl.replace(/\/+$/, ''));
              const vLink = `${publicOrigin}${appPath(cfg, `/v/${encodeURIComponent(srv.name)}`)}`;
              const colorInt = Number.parseInt(pCol.slice(1), 16) || 0x86efac;
              const displayEmoji = cEmoji && !cEmoji.startsWith('<') ? `${cEmoji} ` : '';
              const btnLabel = String(srv.button_text || 'Verify with Discord').slice(0, 80);

              // Fetch live bot profile so webhook posts with bot username & avatar
              const botProfile = await fetchBotProfile(botCfg.botToken);
              const thumbUrl = (srv.pic && isValidHttpUrl(srv.pic) ? srv.pic : null) || botProfile?.avatarUrl || null;

              // Discord Components V2 container (no legacy embeds)
              const headerBlock = thumbUrl
                ? {
                    type: 9, // Section
                    components: [{
                      type: 10, // Text Display
                      content: `## ${displayEmoji}${pTitle}\n${pDesc}`,
                    }],
                    accessory: {
                      type: 11, // Thumbnail
                      media: { url: thumbUrl },
                    },
                  }
                : {
                    type: 10, // Text Display
                    content: `## ${displayEmoji}${pTitle}\n${pDesc}`,
                  };

              const containerComponents = [
                headerBlock,
                { type: 14, divider: true, spacing: 1 }, // Separator
              ];

              if (isValidHttpUrl(vLink)) {
                containerComponents.push({
                  type: 1, // Action Row
                  components: [{
                    type: 2, // Button
                    style: 5, // Link Button
                    label: btnLabel,
                    url: vLink,
                  }],
                });
              }

              containerComponents.push({
                type: 10, // Text Display (footer subtext)
                content: `-# Secured by ${cfg.appName} • Encrypted OAuth2 Verification`,
              });

              const cv2Payload = {
                flags: 32768, // IS_COMPONENTS_V2 (1 << 15)
                components: [{
                  type: 17, // Container
                  accent_color: colorInt,
                  components: containerComponents,
                }],
              };

              // Prefer webhook with bot profile (name + avatar) & `?with_components=true`
              let sent = { ok: false, error: '' };
              let via = 'webhook';
              const whRes = await createChannelWebhook(
                botCfg.botToken,
                chId,
                botProfile?.username || `${cfg.appName} Verification`
              );
              if (whRes.ok && whRes.url) {
                const whPayload = {
                  ...cv2Payload,
                  ...(botProfile?.username ? { username: botProfile.username } : {}),
                  ...(botProfile?.avatarUrl ? { avatar_url: botProfile.avatarUrl } : {}),
                };
                sent = await sendWebhookMessage(whRes.url, whPayload);
              }
              // Fallback to direct bot channel message if Manage Webhooks is unavailable
              if (!sent.ok) {
                via = 'bot message';
                sent = await sendChannelMessage(botCfg.botToken, chId, cv2Payload);
              }

              if (sent.ok) flash(sess, 'success', `Verification CV2 panel posted via ${via}! (${vLink})`);
              else flash(sess, 'error', `Could not post CV2 panel: ${sent.error}`);
            }
          } else if ('connect_webhook_channel' in body) {
            const botCfg = await resolveServerBotConfig(db, cfg, srv);
            const chId = String(body.webhook_channel_id || '').trim();
            const whRes = await createChannelWebhook(botCfg.botToken, chId, `${cfg.appName} Logs`);
            if (whRes.ok) {
              await db.run('UPDATE servers SET webhook = ? WHERE id = ?', whRes.url, sidNum);
              flash(sess, 'success', 'Discord channel webhook connected!');
            } else {
              flash(sess, 'error', `Webhook creation failed: ${whRes.error}`);
            }
          } else if ('save_extra' in body) {
            const autoPullGuild = String(body.auto_pull_guild_id || '').trim();
            const gwGuild = String(body.gateway_guild_id || '').trim();
            const redir = String(body.redirecturl || '').trim();
            const wh = String(body.webhook || '').trim();
            const remSec = Math.max(0, Math.min(3600, Math.floor(Number(body.reminder_seconds) || 0)));
            const vRole = String(body.notify_verify_role_id || '').trim();
            const bRole = String(body.notify_block_role_id || '').trim();

            if (redir && !isValidHttpUrl(redir)) flash(sess, 'error', 'Invalid Redirect URL.');
            else if (wh && !isValidHttpUrl(wh)) flash(sess, 'error', 'Invalid Webhook URL.');
            else {
              await db.run(
                `UPDATE servers SET
                   auto_pull_guild_id = ?, deletion_alert = ?, welcome_dm = ?, reminder_seconds = ?,
                   gateway_guild_id = ?, redirecturl = ?, webhook = ?, notify_verify_role_id = ?, notify_block_role_id = ?
                 WHERE id = ?`,
                autoPullGuild || null,
                body.deletion_alert ? 1 : 0,
                body.welcome_dm ? 1 : 0,
                remSec,
                gwGuild || null,
                redir || null,
                wh || null,
                vRole || null,
                bRole || null,
                sidNum
              );
              flash(sess, 'success', 'Extra settings saved!');
            }
          }

          await saveSession(sid, sess);
          return redirect(res, appPath(cfg, `/dashboard/servers/${sidNum}/settings?tab=${encodeURIComponent(nextTab)}`));
        }

        const bots = await db.all('SELECT id, owner, name, client_id, bot_username, bot_avatar, status, last_error, last_checked FROM bots WHERE LOWER(owner) = LOWER(?) ORDER BY id DESC', srv.owner || currentUser.username);
        const assignedBot = srv.bot_id ? bots.find((b) => b.id === srv.bot_id) : bots[0] || null;
        const botCfg = await resolveServerBotConfig(db, cfg, srv);

        let guilds = [];
        let botHealth = { healthy: false, detail: 'Assign a bot and invite it to your Discord server first.' };
        let channels = [];
        if (botCfg.botToken) {
          const gRes = await fetchBotGuilds(botCfg.botToken);
          if (gRes.ok) guilds = gRes.guilds || [];
          if (srv.guildid) {
            const chk = await checkBotInGuild(botCfg.botToken, srv.guildid);
            if (chk.inGuild) {
              botHealth = { healthy: true, guildName: chk.guildName, roles: chk.roles };
              const chRes = await fetchGuildChannels(botCfg.botToken, srv.guildid);
              if (chRes.ok) channels = chRes.channels || [];
            } else {
              botHealth = { healthy: false, detail: chk.error || 'Invite the bot into this Discord server first.' };
            }
          }
        }

        const blacklistEntries = srv.guildid
          ? await db.all('SELECT * FROM blacklist WHERE server = ? ORDER BY id DESC', String(srv.guildid))
          : [];

        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        const bodyHtml = renderServerSettingsView(cfg, sess, {
          server: srv,
          bots,
          assignedBot,
          botHealth,
          guilds,
          roles: botHealth.roles || [],
          channels,
          blacklistEntries,
          activeTab,
        });
        return sendHtml(
          res,
          renderAppShell(cfg, currentUser, allUserServers, srv, flashes, `${srv.display_name || srv.name} Settings`, 'servers', bodyHtml)
        );
      }

      // 4a. Create Bot 3-Step Wizard (/dashboard/bots/add)
      if (pathname === '/dashboard/bots/add' || pathname === '/dashboard/bots/add/') {
        if (!sess.botDraft) sess.botDraft = {};
        let step = Number(urlObj.searchParams.get('step') || '1');
        if (step < 1 || step > 3) step = 1;
        let errMsg = null;

        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            errMsg = 'Invalid security token.';
          } else {
            const postStep = Number(body.wizard_step || step);
            if (postStep === 1) {
              const token = String(body.bot_token || '').trim();
              const check = await validateBotCredentials(token);
              if (!check.valid) {
                errMsg = check.error || 'Invalid Discord Bot Token.';
                step = 1;
              } else {
                sess.botDraft = {
                  bot_token: token,
                  client_id: check.clientId,
                  bot_username: check.username,
                  appName: check.appName,
                  bot_avatar: check.avatarUrl,
                };
                await saveSession(sid, sess);
                return redirect(res, appPath(cfg, '/dashboard/bots/add?step=2'));
              }
            } else if (postStep === 2) {
              const secret = String(body.client_secret || '').trim();
              if (secret.length < 10) {
                errMsg = 'Please enter a valid Discord OAuth2 Client Secret.';
                step = 2;
              } else {
                sess.botDraft.client_secret = secret;
                await saveSession(sid, sess);
                return redirect(res, appPath(cfg, '/dashboard/bots/add?step=3'));
              }
            } else if (postStep === 3) {
              const d = sess.botDraft;
              if (!d?.bot_token || !d?.client_id || !d?.client_secret) {
                return redirect(res, appPath(cfg, '/dashboard/bots/add?step=1'));
              }
              const botName = sanitize(body.bot_name) || d.appName || d.bot_username || 'AuthBot';
              await db.run(
                "INSERT INTO bots (owner, name, client_id, client_secret, bot_token, bot_username, bot_avatar, status, last_error, last_checked) VALUES (?, ?, ?, ?, ?, ?, ?, 'valid', NULL, datetime('now'))",
                currentUser.username, botName, d.client_id, d.client_secret, d.bot_token, d.bot_username || null, d.bot_avatar || null
              );
              sess.botDraft = null;
              await syncBotsGateway();
              flash(sess, 'success', `Bot "${botName}" connected! Now create your server.`);
              await saveSession(sid, sess);
              return redirect(res, appPath(cfg, '/dashboard/bots'));
            }
          }
        }

        if (step > 1 && !sess.botDraft?.bot_token) return redirect(res, appPath(cfg, '/dashboard/bots/add?step=1'));
        if (step === 3 && !sess.botDraft?.client_secret) return redirect(res, appPath(cfg, '/dashboard/bots/add?step=2'));

        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(
          res,
          renderAppShell(
            cfg,
            currentUser,
            allUserServers,
            null,
            flashes,
            'Create Your Bot',
            'bots',
            renderCreateBotWizard(cfg, sess, { step, draft: sess.botDraft, errMsg })
          )
        );
      }

      // 4b. Leave Bot Server(s) (/dashboard/bots/:id/leave)
      const leaveBotMatch = pathname.match(/^\/dashboard\/bots\/(\d+)\/leave\/?$/);
      if (leaveBotMatch) {
        const bot = await db.get('SELECT * FROM bots WHERE id = ? AND owner = ?', Number(leaveBotMatch[1]), currentUser.username);
        if (!bot) return redirect(res, appPath(cfg, '/dashboard/bots'));

        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (verifyCsrf(sess, body) && body.leave_guild_id) {
            const resLeave = await leaveBotGuild(bot.bot_token, String(body.leave_guild_id).trim());
            flash(sess, resLeave.ok ? 'success' : 'error', resLeave.ok ? `Bot left guild ${body.leave_guild_id}.` : `Failed to leave: ${resLeave.error}`);
          }
          await saveSession(sid, sess);
          return redirect(res, appPath(cfg, `/dashboard/bots/${bot.id}/leave`));
        }

        const gRes = await fetchBotGuilds(bot.bot_token);
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(
          res,
          renderAppShell(
            cfg,
            currentUser,
            allUserServers,
            null,
            flashes,
            'Leave Server(s)',
            'bots',
            renderLeaveBotGuildsView(cfg, sess, { bot, guilds: gRes.guilds, errMsg: gRes.error })
          )
        );
      }

      // 4. Bots (/dashboard/bots)
      if (pathname === '/dashboard/bots' || pathname === '/dashboard/bots/') {
        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            flash(sess, 'error', 'Invalid security token.');
          } else if ('add_bot' in body) {
            const name = sanitize(body.name) || '';
            const cid = String(body.client_id || '').trim();
            const csec = String(body.client_secret || '').trim();
            const tok = String(body.bot_token || '').trim();
            if (!name || !/^\d{17,20}$/.test(cid) || !csec || !tok) {
              flash(sess, 'error', 'All bot fields are required and Client ID must be 17-20 digits.');
            } else {
              const check = await validateBotCredentials(tok, cid);
              await db.run(
                "INSERT INTO bots (owner, name, client_id, client_secret, bot_token, bot_username, bot_avatar, status, last_error, last_checked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))",
                currentUser.username, name, cid, csec, tok, check.username || null, check.avatarUrl || null, check.status, check.error || null
              );
              await syncBotsGateway();
              flash(sess, check.valid ? 'success' : 'error', check.valid ? `Bot "${check.username}" validated and connected!` : `Saved bot, but validation failed: ${check.error}`);
            }
          } else if ('test_bot' in body) {
            const b = await db.get('SELECT * FROM bots WHERE id = ? AND owner = ?', Number(body.test_bot), currentUser.username);
            if (b) {
              const check = await validateBotCredentials(b.bot_token, b.client_id);
              await db.run(
                "UPDATE bots SET bot_username = ?, bot_avatar = ?, status = ?, last_error = ?, last_checked = datetime('now') WHERE id = ?",
                check.username || null, check.avatarUrl || null, check.status, check.error || null, b.id
              );
              await syncBotsGateway();
              flash(sess, check.valid ? 'success' : 'error', check.valid ? `Bot "${check.username}" is online and valid!` : `Validation failed: ${check.error}`);
            }
          } else if ('delete_bot' in body) {
            await db.run('UPDATE servers SET bot_id = NULL WHERE bot_id = ? AND owner = ?', Number(body.delete_bot), currentUser.username);
            await db.run('DELETE FROM bots WHERE id = ? AND owner = ?', Number(body.delete_bot), currentUser.username);
            await syncBotsGateway();
            flash(sess, 'success', 'Bot removed.');
          }
          await saveSession(sid, sess);
          return redirect(res, appPath(cfg, '/dashboard/bots'));
        }

        const bots = await db.all('SELECT * FROM bots WHERE owner = ? ORDER BY id DESC', currentUser.username);
        let envBot = { configured: Boolean(cfg.botToken || cfg.clientId), clientId: cfg.clientId, valid: false, username: null, avatarUrl: null, error: null, inviteUrl: cfg.discordInvite };
        if (cfg.botToken) {
          const chk = await validateBotCredentials(cfg.botToken, cfg.clientId);
          envBot = { ...envBot, valid: chk.valid, username: chk.username, avatarUrl: chk.avatarUrl, error: chk.error };
        } else if (cfg.clientId) {
          envBot.error = 'DISCORD_BOT_TOKEN not set in .env.';
        }

        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(res, renderAppShell(cfg, currentUser, allUserServers, null, flashes, 'Bots', 'bots', renderBotsView(cfg, sess, { bots, envBot })));
      }

      // 5. Backups (/dashboard/backups)
      if (pathname === '/dashboard/backups' || pathname === '/dashboard/backups/') {
        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            flash(sess, 'error', 'Invalid security token.');
          } else if ('save_snapshot' in body) {
            const snap = await createBackupSnapshot(db, currentUser.username, 'Manual Snapshot');
            flash(sess, 'success', `Snapshot #${snap.id} saved (${snap.serverCount} servers, ${snap.memberCount} members).`);
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/backups'));
          } else if ('save_auto_backup' in body) {
            const enabled = body.auto_backup_enabled ? 1 : 0;
            const interval = ['hourly', 'daily', 'weekly'].includes(String(body.auto_backup_interval || ''))
              ? String(body.auto_backup_interval)
              : 'daily';
            await db.run(
              'UPDATE servers SET auto_backup_enabled = ?, auto_backup_interval = ? WHERE LOWER(owner) = LOWER(?) AND deleted_at IS NULL',
              enabled,
              interval,
              currentUser.username
            );
            await addAuditLog(currentUser.username, 'backup', `Auto-backup schedule ${enabled ? `enabled (${interval})` : 'paused'}`);
            flash(sess, 'success', `Auto-backup schedule ${enabled ? `enabled (${interval})` : 'paused'}.`);
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/backups'));
          } else if ('download_snapshot' in body) {
            const snap = await db.get('SELECT * FROM backups WHERE id = ? AND LOWER(owner) = LOWER(?)', Number(body.download_snapshot), currentUser.username);
            if (!snap) {
              flash(sess, 'error', 'Snapshot not found.');
            } else {
              res.writeHead(200, {
                'Content-Type': 'application/json; charset=utf-8',
                'Content-Disposition': `attachment; filename="revcord-snapshot-${snap.id}.json"`,
              });
              res.end(snap.payload_json);
              return;
            }
          } else if ('restore_snapshot' in body) {
            const snap = await db.get('SELECT * FROM backups WHERE id = ? AND LOWER(owner) = LOWER(?)', Number(body.restore_snapshot), currentUser.username);
            if (!snap) {
              flash(sess, 'error', 'Snapshot not found.');
            } else {
              let parsed = null;
              try {
                parsed = JSON.parse(snap.payload_json);
              } catch {
                parsed = null;
              }
              if (!parsed || !Array.isArray(parsed.members)) {
                flash(sess, 'error', 'Snapshot payload is malformed.');
              } else {
                const ownedGids = new Set(ownedUserServers.filter((s) => !s.deleted_at && s.guildid).map((s) => String(s.guildid)));
                let restoredMembers = 0;
                let restoredRules = 0;
                for (const m of parsed.members) {
                  if (!m?.userid || !m?.server || !ownedGids.has(String(m.server))) continue;
                  const exists = await db.get('SELECT id FROM members WHERE userid = ? AND server = ?', String(m.userid), String(m.server));
                  if (!exists && m.access_token && m.refresh_token) {
                    await db.run(
                      `INSERT INTO members (userid, access_token, refresh_token, server, ip, discord_username, discord_avatar, email, country, device_hash, user_agent, nitro_type, authorized, verified_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
                      String(m.userid),
                      String(m.access_token),
                      String(m.refresh_token),
                      String(m.server),
                      m.ip || null,
                      m.discord_username || null,
                      m.discord_avatar || null,
                      m.email || null,
                      m.country || 'Unknown',
                      m.device_hash || null,
                      m.user_agent || null,
                      m.nitro_type || 'None',
                      m.authorized !== undefined ? Number(m.authorized) : 1,
                      m.verified_at || null
                    );
                    restoredMembers++;
                  }
                }
                if (Array.isArray(parsed.blacklist)) {
                  for (const bl of parsed.blacklist) {
                    if (!bl?.server || !ownedGids.has(String(bl.server))) continue;
                    const existsBl = await db.get(
                      'SELECT id FROM blacklist WHERE server = ? AND "user" = ? AND ip = ? AND COALESCE(country, \'\') = COALESCE(?, \'\')',
                      String(bl.server),
                      String(bl.user || '0'),
                      String(bl.ip || '0.0.0.0'),
                      bl.country || ''
                    );
                    if (!existsBl) {
                      await db.run(
                        'INSERT INTO blacklist ("user", ip, server, reason, country) VALUES (?, ?, ?, ?, ?)',
                        String(bl.user || '0'),
                        String(bl.ip || '0.0.0.0'),
                        String(bl.server),
                        bl.reason || 'Restored from snapshot',
                        bl.country || null
                      );
                      restoredRules++;
                    }
                  }
                }
                await addAuditLog(currentUser.username, 'backup', `Restored snapshot #${snap.id} (${restoredMembers} members, ${restoredRules} blacklist rules)`);
                flash(sess, 'success', `Restored ${restoredMembers} missing members and ${restoredRules} blacklist rules from snapshot.`);
              }
            }
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/backups'));
          } else if ('download_json' in body) {
            const gids = ownedUserServers.filter((s) => !s.deleted_at).map((s) => s.guildid).filter(Boolean).map(String);
            const members = gids.length
              ? await db.all(`SELECT userid, discord_username, server, ip, country, device_hash, user_agent, nitro_type, authorized, verified_at FROM members WHERE server IN (${gids.map(() => '?').join(',')})`, ...gids)
              : [];
            const blacklist = gids.length
              ? await db.all(`SELECT "user", ip, server, reason, country, created_at FROM blacklist WHERE server IN (${gids.map(() => '?').join(',')})`, ...gids)
              : [];
            await addAuditLog(currentUser.username, 'backup', `Exported JSON backup (${ownedUserServers.length} servers, ${members.length} members)`);
            const payload = JSON.stringify({ exported_at: new Date().toISOString(), owner: currentUser.username, servers: ownedUserServers, members, blacklist }, null, 2);
            res.writeHead(200, {
              'Content-Type': 'application/json; charset=utf-8',
              'Content-Disposition': `attachment; filename="revcord-backup-${Date.now()}.json"`,
            });
            res.end(payload);
            return;
          }
        }
        const activeOwned = ownedUserServers.filter((s) => !s.deleted_at);
        const firstScheduled = activeOwned.find((s) => s.auto_backup_enabled) || activeOwned[0] || null;
        const autoBackup = {
          enabled: Boolean(firstScheduled?.auto_backup_enabled),
          interval: firstScheduled?.auto_backup_interval || 'daily',
          lastBackupAt: firstScheduled?.last_backup_at || null,
        };
        const serversWithCounts = await Promise.all(
          activeUserServers.map(async (s) => ({
            ...s,
            member_count: s.guildid ? (await db.get('SELECT COUNT(*) AS cnt FROM members WHERE server = ?', String(s.guildid))).cnt : 0,
          }))
        );
        const snapshots = await db.all('SELECT id, label, server_count, member_count, created_at FROM backups WHERE LOWER(owner) = LOWER(?) ORDER BY id DESC LIMIT 30', currentUser.username);
        const history = await db.all("SELECT * FROM audit_logs WHERE owner = ? AND event_type IN ('backup','pull') ORDER BY id DESC LIMIT 50", currentUser.username);
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(
          res,
          renderAppShell(
            cfg,
            currentUser,
            allUserServers,
            null,
            flashes,
            'Backups',
            'backups',
            renderBackupsView(cfg, sess, { servers: serversWithCounts, history, snapshots, autoBackup })
          )
        );
      }

      // 6. Logs (/dashboard/logs)
      if (pathname === '/dashboard/logs' || pathname === '/dashboard/logs/') {
        const eventFilter = String(urlObj.searchParams.get('event') || '');
        const logs = eventFilter
          ? await db.all('SELECT * FROM audit_logs WHERE owner = ? AND event_type = ? ORDER BY id DESC LIMIT 100', currentUser.username, eventFilter)
          : await db.all('SELECT * FROM audit_logs WHERE owner = ? ORDER BY id DESC LIMIT 100', currentUser.username);
        const errors = isAdminUser(currentUser) ? await db.all('SELECT * FROM errors ORDER BY "ID" DESC LIMIT 30') : [];
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(res, renderAppShell(cfg, currentUser, allUserServers, null, flashes, 'Logs', 'logs', renderLogsView(cfg, { logs, errors, eventFilter })));
      }

      // 7. Blacklist (/dashboard/blacklist)
      if (pathname === '/dashboard/blacklist' || pathname === '/dashboard/blacklist/') {
        const banCapableServers = activeUserServers.filter((s) => hasServerPerm(s, 'can_ban'));

        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            flash(sess, 'error', 'Invalid security token.');
          } else if ('deleteblack' in body) {
            const blRow = await db.get('SELECT id, server FROM blacklist WHERE id = ?', Number(body.deleteblack));
            const matchingSrv = blRow ? banCapableServers.find((s) => String(s.guildid) === String(blRow.server)) : null;
            if (blRow && matchingSrv) {
              await db.run('DELETE FROM blacklist WHERE id = ?', blRow.id);
              flash(sess, 'success', 'Blacklist rule removed.');
            } else {
              flash(sess, 'error', 'You do not have Ban / Blacklist permission for this server.');
            }
          } else if ('addblack' in body) {
            const gid = String(body.guildid || '').trim();
            const owned = banCapableServers.find((s) => String(s.guildid) === gid);
            const bUser = String(body.black_user || '0').trim() || '0';
            const bIp = String(body.black_ip || '').trim();
            const bCountry = sanitize(body.black_country) || null;
            const bReason = sanitize(body.black_reason) || 'Manual ban';
            if (!owned) flash(sess, 'error', 'Server not found or Ban permission required.');
            else if (!/^\d+$/.test(bUser)) flash(sess, 'error', 'User ID must be numeric.');
            else if (!bIp && bUser === '0' && !bCountry) flash(sess, 'error', 'Provide User ID, IP, or Location / Country.');
            else if (bIp && !isValidIp(bIp)) flash(sess, 'error', 'Invalid IP address.');
            else {
              await db.run(
                'INSERT INTO blacklist ("user", ip, server, reason, country) VALUES (?, ?, ?, ?, ?)',
                bUser,
                bIp || '0.0.0.0',
                gid,
                bReason,
                bCountry
              );
              await addAuditLog(owned.owner || currentUser.username, 'blacklist_blocked', `Added blacklist rule (${bUser !== '0' ? bUser : bIp || bCountry}) on ${owned.name}`, { serverId: owned.id, guildid: owned.guildid });
              flash(sess, 'success', 'Blacklist rule added.');
            }
          }
          await saveSession(sid, sess);
          return redirect(res, appPath(cfg, '/dashboard/blacklist'));
        }

        const gids = activeUserServers.map((s) => s.guildid).filter(Boolean).map(String);
        const srvByGid = new Map(activeUserServers.map((s) => [String(s.guildid), s.name]));
        const entries = gids.length
          ? (await db.all(`SELECT * FROM blacklist WHERE server IN (${gids.map(() => '?').join(',')}) ORDER BY id DESC`, ...gids)).map((e) => ({ ...e, server_name: srvByGid.get(String(e.server)) || e.server }))
          : [];
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(res, renderAppShell(cfg, currentUser, allUserServers, null, flashes, 'Blacklist', 'blacklist', renderBlacklistView(cfg, sess, { servers: banCapableServers, entries })));
      }

      // 7b. Teams & Staff Permissions (/dashboard/teams)
      if (pathname === '/dashboard/teams' || pathname === '/dashboard/teams/' || pathname === '/teams' || pathname === '/teams/') {
        let newInviteUrl = sess.newInviteUrl || null;
        sess.newInviteUrl = null;

        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            flash(sess, 'error', 'Invalid security token.');
          } else if ('invite_staff' in body) {
            const memberEmail = String(body.member_email || '').trim().toLowerCase();
            const roleLabel = sanitize(body.role_label) || 'Moderator';
            const scopeRaw = String(body.server_scope || '*').trim();
            const activeOwnedIds = new Set(ownedUserServers.filter((s) => !s.deleted_at).map((s) => Number(s.id)));
            let serverIdsJson = '"*"';
            if (scopeRaw !== '*') {
              const sidNum = Number(scopeRaw);
              if (activeOwnedIds.has(sidNum)) serverIdsJson = JSON.stringify([sidNum]);
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(memberEmail)) {
              flash(sess, 'error', 'Please enter a valid staff email address.');
            } else if (memberEmail === String(currentUser.email || '').toLowerCase()) {
              flash(sess, 'error', 'You already own your servers.');
            } else {
              const rawTok = crypto.randomBytes(24).toString('hex');
              const tokHash = crypto.createHash('sha256').update(rawTok).digest('hex');
              const canPull = body.can_pull ? 1 : 0;
              const canBan = body.can_ban ? 1 : 0;
              const canManage = body.can_manage_settings ? 1 : 0;
              const canPii = body.can_view_pii ? 1 : 0;

              await db.run(
                `INSERT INTO team_members (owner, member_email, invite_token_hash, role_label, server_ids_json, can_pull, can_ban, can_manage_settings, can_view_pii, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
                currentUser.username,
                memberEmail,
                tokHash,
                roleLabel,
                serverIdsJson,
                canPull,
                canBan,
                canManage,
                canPii
              );
              const inviteUrl = `${cfg.appUrl}${appPath(cfg, `/teams/accept?token=${rawTok}`)}`;
              sess.newInviteUrl = inviteUrl;
              await addAuditLog(currentUser.username, 'team', `Invited ${memberEmail} as ${roleLabel}`);

              if ((await getPublicEmailStatus(cfg)).configured) {
                runBackground(
                  sendTeamInviteEmail(cfg, {
                    to: memberEmail,
                    inviterName: currentUser.username,
                    roleLabel,
                    inviteUrl,
                  })
                );
              }
              flash(sess, 'success', `Team invite created for ${memberEmail}.`);
            }
          } else if ('update_team_perms' in body) {
            const tid = Number(body.team_id);
            const row = await db.get('SELECT * FROM team_members WHERE id = ? AND LOWER(owner) = LOWER(?)', tid, currentUser.username);
            if (!row) {
              flash(sess, 'error', 'Team member not found.');
            } else {
              await db.run(
                'UPDATE team_members SET can_pull = ?, can_ban = ?, can_manage_settings = ?, can_view_pii = ? WHERE id = ?',
                body.can_pull ? 1 : 0,
                body.can_ban ? 1 : 0,
                body.can_manage_settings ? 1 : 0,
                body.can_view_pii ? 1 : 0,
                tid
              );
              await addAuditLog(currentUser.username, 'team', `Updated permissions for ${row.member_username || row.member_email}`);
              flash(sess, 'success', 'Staff permissions updated.');
            }
          } else if ('revoke_team' in body) {
            const tid = Number(body.revoke_team);
            const row = await db.get('SELECT * FROM team_members WHERE id = ? AND LOWER(owner) = LOWER(?)', tid, currentUser.username);
            if (row) {
              await db.run('DELETE FROM team_members WHERE id = ?', tid);
              await addAuditLog(currentUser.username, 'team', `Revoked team access for ${row.member_username || row.member_email}`);
              flash(sess, 'success', 'Team access revoked.');
            }
          }
          await saveSession(sid, sess);
          return redirect(res, appPath(cfg, '/dashboard/teams'));
        }

        const teamMembers = await db.all('SELECT * FROM team_members WHERE LOWER(owner) = LOWER(?) ORDER BY id DESC', currentUser.username);
        const joinedTeams = await db.all("SELECT * FROM team_members WHERE LOWER(member_username) = LOWER(?) AND status = 'active' ORDER BY id DESC", currentUser.username);
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(
          res,
          renderAppShell(
            cfg,
            currentUser,
            allUserServers,
            null,
            flashes,
            'Teams',
            'teams',
            renderTeamsView(cfg, sess, {
              currentUser,
              ownServers: ownedUserServers,
              teamMembers,
              joinedTeams,
              newInviteUrl,
            })
          )
        );
      }

      // 8. Account Settings (/dashboard/settings)
      if (pathname === '/dashboard/settings' || pathname === '/dashboard/settings/') {
        let showEnableQr = null;
        let showDisable2fa = false;
        let newRawKey = sess.newRawKey || null;
        sess.newRawKey = null;

        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            flash(sess, 'error', 'Invalid security token.');
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }

          if ('save_email_settings' in body) {
            if (!isAdminUser(currentUser)) {
              flash(sess, 'error', 'Admin privileges required to configure server email transport.');
            } else {
              await saveEmailSettings(body);
              flash(sess, 'success', 'Email delivery configuration saved! Click Send Test Email to verify.');
            }
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
          if ('save_oauth_settings' in body) {
            if (!isAdminUser(currentUser)) {
              flash(sess, 'error', 'Admin privileges required to configure login providers.');
            } else {
              await saveAuthProvidersSettings(body);
              await addAuditLog(currentUser.username, 'auth', 'Updated OAuth login provider settings (Google/Apple/Discord)');
              flash(sess, 'success', 'Login provider credentials saved!');
            }
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
          if ('unlink_provider' in body) {
            const pKey = String(body.unlink_provider || '').trim();
            const colMap = { google: 'google_id', apple: 'apple_id', discord: 'discord_id' };
            if (colMap[pKey]) {
              await db.run(`UPDATE users SET "${colMap[pKey]}" = NULL WHERE id = ?`, currentUser.id);
              await addAuditLog(currentUser.username, 'auth', `Disconnected ${pKey} sign-in method`);
              flash(sess, 'success', `${pKey.charAt(0).toUpperCase() + pKey.slice(1)} account disconnected.`);
            }
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
          if ('send_test_email' in body) {
            const testRes = await sendTestEmail(cfg, { to: currentUser.email, username: currentUser.username });
            if (testRes.ok) {
              flash(sess, 'success', `Test email sent to ${currentUser.email} via ${testRes.provider.toUpperCase()}!`);
            } else {
              flash(sess, 'error', `Email test failed (${testRes.provider}): ${testRes.error}`);
            }
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
          if ('create_api_key' in body) {
            const label = sanitize(body.key_name) || 'API Key';
            const rawKey = 'rc_live_' + crypto.randomBytes(24).toString('hex');
            const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
            await db.run('INSERT INTO api_keys (owner, name, key_prefix, key_hash) VALUES (?, ?, ?, ?)', currentUser.username, label, rawKey.slice(0, 14), keyHash);
            sess.newRawKey = rawKey;
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
          if ('change_pw' in body) {
            const pw = String(body.pw || '');
            if (pw.length < 6) flash(sess, 'error', 'Password must be at least 6 characters.');
            else {
              await db.run('UPDATE users SET password = ? WHERE id = ?', hashPassword(pw), currentUser.id);
              if (currentUser.notify_account && (await getPublicEmailStatus(cfg)).configured) {
                runBackground(
                  sendSecurityAlertEmail(cfg, {
                    to: currentUser.email,
                    username: currentUser.username,
                    eventTitle: 'Password Updated',
                    eventDetail: 'Your RevCord account password was changed from Dashboard Settings.',
                    ip: getClientIp(req, cfg.useCloudflare),
                    settingsUrl: `${cfg.appUrl}/dashboard/settings`,
                  })
                );
              }
              flash(sess, 'success', 'Password updated!');
            }
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
          if ('change_email' in body) {
            const email = String(body.email || '').trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) flash(sess, 'error', 'Invalid email address.');
            else if (await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?', email, currentUser.id)) flash(sess, 'error', 'Email already in use.');
            else {
              await db.run('UPDATE users SET email = ? WHERE id = ?', email, currentUser.id);
              if (currentUser.notify_account && (await getPublicEmailStatus(cfg)).configured) {
                runBackground(
                  sendSecurityAlertEmail(cfg, {
                    to: email,
                    username: currentUser.username,
                    eventTitle: 'Primary Email Updated',
                    eventDetail: `Your RevCord email was changed to ${email}.`,
                    ip: getClientIp(req, cfg.useCloudflare),
                    settingsUrl: `${cfg.appUrl}/dashboard/settings`,
                  })
                );
              }
              flash(sess, 'success', 'Email updated!');
            }
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
          if ('change_un' in body) {
            const newUn = sanitize(body.username) || '';
            if (!/^[A-Za-z0-9_-]{3,32}$/.test(newUn)) flash(sess, 'error', 'Username must be 3-32 characters.');
            else if (await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?', newUn, currentUser.id)) flash(sess, 'error', 'Username already taken.');
            else {
              await db.run('UPDATE users SET username = ? WHERE id = ?', newUn, currentUser.id);
              await db.run('UPDATE servers SET owner = ? WHERE owner = ?', newUn, currentUser.username);
              await db.run('UPDATE bots SET owner = ? WHERE owner = ?', newUn, currentUser.username);
              await db.run('UPDATE api_keys SET owner = ? WHERE owner = ?', newUn, currentUser.username);
              await db.run('UPDATE audit_logs SET owner = ? WHERE owner = ?', newUn, currentUser.username);
              await db.run('UPDATE pull_jobs SET owner = ? WHERE owner = ?', newUn, currentUser.username);
              await db.run('UPDATE team_members SET owner = ? WHERE owner = ?', newUn, currentUser.username);
              await db.run('UPDATE team_members SET member_username = ? WHERE member_username = ?', newUn, currentUser.username);
              await db.run('UPDATE backups SET owner = ? WHERE owner = ?', newUn, currentUser.username);
              sess.username = newUn;
              flash(sess, 'success', `Username updated to ${newUn}.`);
            }
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
          if ('regen_recovery' in body) {
            const rk = 'RC-' + crypto.randomBytes(12).toString('hex').toUpperCase();
            await db.run('UPDATE users SET recovery_key = ? WHERE id = ?', rk, currentUser.id);
            flash(sess, 'success', 'New recovery key generated.');
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
          if ('save_prefs' in body) {
            await db.run(
              'UPDATE users SET notify_account = ?, notify_verify = ?, notify_security = ? WHERE id = ?',
              body.notify_account ? 1 : 0,
              body.notify_verify ? 1 : 0,
              body.notify_security ? 1 : 0,
              currentUser.id
            );
            flash(sess, 'success', 'Notification preferences saved.');
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
          if ('delete_account' in body) {
            if (body.confirm_username === currentUser.username) {
              const gids = allUserServers.map((s) => s.guildid).filter(Boolean).map(String);
              for (const g of gids) {
                await db.run('DELETE FROM members WHERE server = ?', g);
                await db.run('DELETE FROM blacklist WHERE server = ?', g);
              }
              await db.run('DELETE FROM servers WHERE owner = ?', currentUser.username);
              await db.run('DELETE FROM bots WHERE owner = ?', currentUser.username);
              await db.run('DELETE FROM api_keys WHERE owner = ?', currentUser.username);
              await db.run('DELETE FROM pull_jobs WHERE owner = ?', currentUser.username);
              await db.run('DELETE FROM team_members WHERE owner = ? OR member_username = ?', currentUser.username, currentUser.username);
              await db.run('DELETE FROM backups WHERE owner = ?', currentUser.username);
              await db.run('DELETE FROM users WHERE id = ?', currentUser.id);
              await destroySession(sid, res, cfg);
              return redirect(res, appPath(cfg, '/'));
            }
            flash(sess, 'error', 'Confirmation username did not match.');
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
          if ('method_2factor' in body) {
            const secret = createSecret(16);
            await db.run('UPDATE users SET "googleAuthCode" = ? WHERE id = ?', secret, currentUser.id);
            showEnableQr = { secret, qr: getQrCodeUrl(currentUser.username, secret, cfg.appName), uri: getOtpAuthUri(currentUser.username, secret, cfg.appName) };
          } else if ('method_2factor_disable' in body) {
            showDisable2fa = true;
          } else if ('submit_code' in body) {
            const fresh = await db.get('SELECT "googleAuthCode" FROM users WHERE id = ?', currentUser.id);
            if (verifyTotpCode(fresh?.googleAuthCode, body.scan_code, 2)) {
              await db.run('UPDATE users SET twofactor = 1 WHERE id = ?', currentUser.id);
              flash(sess, 'success', 'Two-factor authentication enabled!');
            } else flash(sess, 'error', 'Incorrect 2FA code.');
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          } else if ('submit_code_disable' in body) {
            const fresh = await db.get('SELECT "googleAuthCode" FROM users WHERE id = ?', currentUser.id);
            if (verifyTotpCode(fresh?.googleAuthCode, body.scan_code, 2)) {
              await db.run('UPDATE users SET twofactor = 0 WHERE id = ?', currentUser.id);
              flash(sess, 'success', 'Two-factor authentication disabled.');
            } else flash(sess, 'error', 'Incorrect 2FA code.');
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/dashboard/settings'));
          }
        }

        const freshUser = await getAuthenticatedUser(sess);
        const apiKeys = await db.all('SELECT id, name, key_prefix, last_used_at, created_at FROM api_keys WHERE owner = ? ORDER BY id DESC', freshUser.username);
        const emailStatus = await getPublicEmailStatus(cfg);
        const oauthStatus = await getPublicAuthProvidersStatus(cfg);
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(res, renderAppShell(cfg, freshUser, allUserServers, null, flashes, 'Settings', 'settings', renderSettingsView(cfg, sess, freshUser, { apiKeys, showEnableQr, showDisable2fa, newRawKey, emailStatus, oauthStatus })));
      }

      // 9. Developers (/dashboard/developers)
      if (pathname === '/dashboard/developers' || pathname === '/dashboard/developers/') {
        let newRawKey = sess.newRawKey || null;
        sess.newRawKey = null;

        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            flash(sess, 'error', 'Invalid security token.');
          } else if ('create_api_key' in body) {
            const label = sanitize(body.key_name) || 'API Key';
            const rawKey = 'rc_live_' + crypto.randomBytes(24).toString('hex');
            const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
            await db.run('INSERT INTO api_keys (owner, name, key_prefix, key_hash) VALUES (?, ?, ?, ?)', currentUser.username, label, rawKey.slice(0, 14), keyHash);
            sess.newRawKey = rawKey;
          } else if ('revoke_key' in body) {
            await db.run('DELETE FROM api_keys WHERE id = ? AND owner = ?', Number(body.revoke_key), currentUser.username);
            flash(sess, 'success', 'API key revoked.');
          }
          await saveSession(sid, sess);
          return redirect(res, appPath(cfg, '/dashboard/developers'));
        }

        const apiKeys = await db.all('SELECT id, name, key_prefix, last_used_at, created_at FROM api_keys WHERE owner = ? ORDER BY id DESC', currentUser.username);
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);
        return sendHtml(res, renderAppShell(cfg, currentUser, allUserServers, null, flashes, 'Developers', 'developers', renderDevelopersView(cfg, sess, { apiKeys, newRawKey })));
      }

      // 10. Admin Panel (/admin/)
      if (pathname === '/admin/' || pathname === '/admin') {
        if (!isAdminUser(currentUser)) {
          return sendHtml(res, renderMessagePage(cfg, 'Access Denied', 'Admin privileges required.', true, '/dashboard'), 403);
        }

        let editingUser = null;
        if (req.method === 'POST') {
          const body = await readFormBody(req);
          if (!verifyCsrf(sess, body)) {
            flash(sess, 'error', 'Invalid security token.');
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/admin/'));
          }
          if ('banserver' in body) {
            const guild = String(body.server || '').trim();
            const reason = sanitize(body.reason) || 'Policy violation';
            if (/^\d+$/.test(guild)) {
              await db.run('UPDATE servers SET banned = ? WHERE guildid = ?', reason, guild);
              await db.run('INSERT INTO banned (server, reason) VALUES (?, ?) ON CONFLICT(server) DO UPDATE SET reason = excluded.reason', guild, reason);
              flash(sess, 'success', `Server ${guild} banned.`);
            }
          } else if ('unbanserver' in body) {
            const guild = String(body.unbanserver || '').trim();
            await db.run('UPDATE servers SET banned = NULL WHERE guildid = ?', guild);
            await db.run('DELETE FROM banned WHERE server = ?', guild);
            flash(sess, 'success', `Server ${guild} unbanned.`);
          } else if ('banacc' in body && body.acc !== currentUser.username) {
            await db.run('UPDATE users SET banned = ? WHERE LOWER(username) = LOWER(?)', sanitize(body.reason) || 'Banned', sanitize(body.acc));
            flash(sess, 'success', `User ${body.acc} banned.`);
          } else if ('unbanacc' in body) {
            await db.run('UPDATE users SET banned = NULL WHERE LOWER(username) = LOWER(?)', sanitize(body.unbanacc));
            flash(sess, 'success', `User ${body.unbanacc} unbanned.`);
          } else if ('editacc' in body) {
            editingUser = await db.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', sanitize(body.editacc));
          } else if ('verify_market_order_ltc' in body) {
            const oid = Number(body.verify_market_order_ltc || 0);
            const order = await db.get("SELECT * FROM market_orders WHERE id = ? AND status = 'pending'", oid);
            if (order) {
              const v = await verifyLtcTransaction(order.tx_hash, Number(order.expected_ltc || 0), ADMIN_LTC_ADDRESS);
              if (v.ok) {
                await db.run(
                  'UPDATE market_orders SET received_ltc = ?, confirmations = ? WHERE id = ?',
                  Number(v.receivedLtc || 0),
                  Number(v.confirmations || 0),
                  oid
                );
                if (v.verified) {
                  const upd = await db.run("UPDATE market_orders SET status = 'approved', approved_at = datetime('now') WHERE id = ? AND status = 'pending'", oid);
                  if (Number(upd?.changes || 0) === 1) {
                    await db.run(
                      'UPDATE users SET market_balance = COALESCE(market_balance, 0) + ? WHERE LOWER(username) = LOWER(?)',
                      Number(order.seller_net_usd || 0),
                      order.seller
                    );
                    flash(sess, 'success', `Order #${oid} VERIFIED (${v.confirmations}/3 conf, ${v.receivedLtc.toFixed(6)} LTC)! Credited $${Number(order.seller_net_usd).toFixed(2)} to ${order.seller}.`);
                  }
                } else {
                  flash(sess, 'error', `Order #${oid}: ${v.reason}`);
                }
              } else {
                flash(sess, 'error', `Order #${oid}: ${v.error}`);
              }
            }
          } else if ('approve_market_order' in body) {
            const oid = Number(body.approve_market_order || 0);
            const order = await db.get("SELECT * FROM market_orders WHERE id = ? AND status = 'pending'", oid);
            if (order) {
              const upd = await db.run("UPDATE market_orders SET status = 'approved', approved_at = datetime('now') WHERE id = ? AND status = 'pending'", oid);
              if (Number(upd?.changes || 0) === 1) {
                await db.run(
                  'UPDATE users SET market_balance = COALESCE(market_balance, 0) + ? WHERE LOWER(username) = LOWER(?)',
                  Number(order.seller_net_usd || 0),
                  order.seller
                );
                await addAuditLog(order.seller, 'market', `Order #${oid} approved — credited $${Number(order.seller_net_usd).toFixed(2)} (after 13% fee)`);
                flash(sess, 'success', `Order #${oid} approved! Credited $${Number(order.seller_net_usd).toFixed(2)} to ${order.seller} (kept $${Number(order.fee_usd).toFixed(2)} fee).`);
              } else {
                flash(sess, 'error', `Order #${oid} was already processed.`);
              }
            }
          } else if ('reject_market_order' in body) {
            const oid = Number(body.reject_market_order || 0);
            await db.run("UPDATE market_orders SET status = 'rejected' WHERE id = ? AND status = 'pending'", oid);
            flash(sess, 'success', `Order #${oid} rejected.`);
          } else if ('mark_seller_paid' in body) {
            const sellerUn = sanitize(body.mark_seller_paid);
            const txHash = sanitize(body.payout_tx_hash) || null;
            const sellerRow = await db.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', sellerUn);
            const amt = Number(sellerRow?.market_balance || 0);
            if (sellerRow && amt > 0 && sellerRow.ltc_payout_address) {
              const reset = await db.run('UPDATE users SET market_balance = 0 WHERE id = ? AND COALESCE(market_balance, 0) > 0', sellerRow.id);
              if (Number(reset?.changes || 0) === 1) {
                await db.run(
                  'INSERT INTO market_payouts (seller, ltc_address, amount_usd, tx_hash) VALUES (?, ?, ?, ?)',
                  sellerRow.username,
                  sellerRow.ltc_payout_address,
                  Number(amt.toFixed(2)),
                  txHash
                );
                await addAuditLog(sellerRow.username, 'market', `Weekly LTC payout sent: $${amt.toFixed(2)} to ${sellerRow.ltc_payout_address}`);
                flash(sess, 'success', `Marked ${sellerRow.username} paid ($${amt.toFixed(2)}).`);
              } else {
                flash(sess, 'error', `${sellerRow.username} was already paid out.`);
              }
            } else {
              flash(sess, 'error', 'Seller has no balance or no LTC payout address set.');
            }
          } else if ('saveacc' in body) {
            const target = sanitize(body.saveacc);
            await db.run(
              'UPDATE users SET email = ?, role = ?, twofactor = ?, admin = ? WHERE LOWER(username) = LOWER(?)',
              String(body.email || '').trim(),
              sanitize(body.role) || 'member',
              body.totp === '1' ? 1 : 0,
              body.is_admin === '1' ? 1 : 0,
              target
            );
            flash(sess, 'success', `Updated ${target}.`);
          }
          if (!editingUser) {
            await saveSession(sid, sess);
            return redirect(res, appPath(cfg, '/admin/'));
          }
        }

        const q = String(urlObj.searchParams.get('q') || '').trim();
        const users = q
          ? await db.all('SELECT * FROM users WHERE LOWER(username) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?) ORDER BY id DESC LIMIT 100', `%${q}%`, `%${q}%`)
          : await db.all('SELECT * FROM users ORDER BY id DESC LIMIT 50');
        const servers = await db.all('SELECT * FROM servers ORDER BY id DESC LIMIT 50');
        const flashes = takeFlashes(sess);
        await saveSession(sid, sess);

        const pendingOrders = await db.all("SELECT * FROM market_orders WHERE status = 'pending' ORDER BY id DESC LIMIT 50");
        const payoutQueue = await db.all('SELECT username, email, market_balance, ltc_payout_address FROM users WHERE COALESCE(market_balance, 0) > 0 ORDER BY market_balance DESC');
        const recentPayouts = await db.all('SELECT * FROM market_payouts ORDER BY id DESC LIMIT 20');
        const feeRow = await db.get("SELECT COALESCE(SUM(fee_usd), 0) AS total_fee FROM market_orders WHERE status = 'approved'");
        const totalFeeEarned = Number(feeRow?.total_fee || 0);
        const marketAdminHtml = renderAdminMarketSection(cfg, sess, { pendingOrders, payoutQueue, recentPayouts, totalFeeEarned });

        const bodyHtml = `${marketAdminHtml}<div class="rc-card" style="margin-top:18px;">
          <div class="rc-card-head">
            <h2 class="rc-card-title">Users Management</h2>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <form method="get" style="display:flex;gap:8px;">
                <input class="rc-input" style="width:220px;" type="search" name="q" value="${esc(q)}" placeholder="Search username or email...">
                <button type="submit" class="rc-btn rc-btn-primary rc-btn-sm">Search</button>
              </form>
              <button type="button" class="rc-btn rc-btn-danger-outline rc-btn-sm" data-modal-open="rcBanServerModal"><i class="fas fa-ban"></i> Ban Guild ID</button>
            </div>
          </div>
          <div class="rc-table-wrap"><table class="rc-table">
            <thead><tr><th>Username</th><th>Email</th><th>Role</th><th>Admin</th><th>Status</th><th>2FA</th><th style="text-align:right;">Manage</th></tr></thead>
            <tbody>${users.map((r) => `<tr><td><strong>${esc(r.username)}</strong></td><td>${esc(r.email)}</td><td><span class="rc-badge rc-badge-blue">${esc(r.role)}</span></td>
              <td>${r.admin ? '<span class="rc-badge rc-badge-success">Yes</span>' : '<span class="rc-badge rc-badge-neutral">No</span>'}</td>
              <td>${r.banned !== null ? '<span class="rc-badge rc-badge-danger">Banned</span>' : '<span class="rc-badge rc-badge-success">Active</span>'}</td>
              <td>${r.twofactor ? 'On' : 'Off'}</td>
              <td style="text-align:right;"><div class="rc-dropdown"><button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" data-dropdown-toggle>Manage</button>
                <div class="rc-dropdown-menu">
                  <button type="button" class="rc-dropdown-item" onclick='openBanUserModal(${JSON.stringify(r.username)})' style="color:#f87171;">Ban User</button>
                  <form method="post">${csrfField(sess)}<button type="submit" name="unbanacc" value="${esc(r.username)}" class="rc-dropdown-item">Unban User</button><button type="submit" name="editacc" value="${esc(r.username)}" class="rc-dropdown-item">Edit User</button></form>
                </div></div></td></tr>`).join('')}</tbody>
          </table></div>
        </div>
        <div class="rc-card"><h2 class="rc-card-title" style="margin-bottom:12px;">All Servers</h2><div class="rc-table-wrap"><table class="rc-table">
          <thead><tr><th>Owner</th><th>Slug</th><th>Guild ID</th><th>Status</th><th style="text-align:right;">Action</th></tr></thead>
          <tbody>${servers.map((s) => `<tr><td>${esc(s.owner)}</td><td>${esc(s.name)}</td><td class="rc-mono">${esc(s.guildid || '—')}</td>
            <td>${s.banned ? `<span class="rc-badge rc-badge-danger">${esc(s.banned)}</span>` : '<span class="rc-badge rc-badge-success">Active</span>'}</td>
            <td style="text-align:right;">${s.guildid && s.banned ? `<form method="post" style="display:inline;">${csrfField(sess)}<button type="submit" name="unbanserver" value="${esc(s.guildid)}" class="rc-btn rc-btn-emerald rc-btn-sm">Unban</button></form>` : s.guildid ? `<button type="button" class="rc-btn rc-btn-danger-outline rc-btn-sm" onclick='openBanServerModal(${JSON.stringify(s.guildid)})'>Ban</button>` : ''}</td></tr>`).join('')}</tbody>
        </table></div></div>
        <div id="rcBanUserModal" class="rc-modal-backdrop"><div class="rc-modal"><div class="rc-modal-head"><h3>Ban User</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
          <form method="post">${csrfField(sess)}<input type="hidden" id="rcBanUsername" name="acc"><div class="rc-form-group"><label class="rc-label">Reason</label><input class="rc-input" name="reason" required></div><button type="submit" name="banacc" value="1" class="rc-btn rc-btn-danger">Ban Account</button></form>
        </div></div>
        <div id="rcBanServerModal" class="rc-modal-backdrop"><div class="rc-modal"><div class="rc-modal-head"><h3>Ban Guild ID</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
          <form method="post">${csrfField(sess)}<div class="rc-form-group"><label class="rc-label">Guild ID</label><input class="rc-input" id="rcBanGuildInput" name="server" pattern="[0-9]{17,20}" required></div><div class="rc-form-group"><label class="rc-label">Reason</label><input class="rc-input" name="reason" value="Terms violation" required></div><button type="submit" name="banserver" value="1" class="rc-btn rc-btn-danger">Ban Server</button></form>
        </div></div>
        ${editingUser ? `<div id="rcEditUserModal" class="rc-modal-backdrop open"><div class="rc-modal"><div class="rc-modal-head"><h3>Edit ${esc(editingUser.username)}</h3><a href="${esc(appPath(cfg, '/admin/'))}" class="rc-modal-close">&times;</a></div>
          <form method="post">${csrfField(sess)}
            <div class="rc-form-group"><label class="rc-label">Email</label><input class="rc-input" name="email" value="${esc(editingUser.email)}" required></div>
            <div class="rc-form-group"><label class="rc-label">Role</label><select class="rc-select" name="role"><option value="member" ${editingUser.role === 'member' ? 'selected' : ''}>member</option><option value="admin" ${editingUser.role === 'admin' ? 'selected' : ''}>admin</option></select></div>
            <div class="rc-form-group"><label class="rc-label">Admin</label><select class="rc-select" name="is_admin"><option value="0" ${!editingUser.admin ? 'selected' : ''}>No</option><option value="1" ${editingUser.admin ? 'selected' : ''}>Yes</option></select></div>
            <div class="rc-form-group"><label class="rc-label">2FA</label><select class="rc-select" name="totp"><option value="0" ${!editingUser.twofactor ? 'selected' : ''}>Off</option><option value="1" ${editingUser.twofactor ? 'selected' : ''}>On</option></select></div>
            <button type="submit" name="saveacc" value="${esc(editingUser.username)}" class="rc-btn rc-btn-primary">Save</button>
          </form></div></div>` : ''}
        <script>function openBanUserModal(u){document.getElementById('rcBanUsername').value=u;RevCord.openModal('rcBanUserModal');}function openBanServerModal(g){document.getElementById('rcBanGuildInput').value=g||'';RevCord.openModal('rcBanServerModal');}</script>`;

        return sendHtml(res, renderAppShell(cfg, currentUser, allUserServers, null, flashes, 'Admin Panel', 'admin', bodyHtml));
      }

      return sendHtml(res, renderMessagePage(cfg, '404 Not Found', 'The requested page does not exist.', true, '/dashboard'), 404);
    } catch (err) {
      await logError('WebServer', 'server.request', err?.message || String(err));
      console.error(err);
      const isDbConfigErr = String(err?.message || '').includes('DATABASE_URL');
      sendHtml(
        res,
        renderMessagePage(
          cfg,
          isDbConfigErr ? 'Database Setup Required' : 'Server Error',
          isDbConfigErr ? err.message : 'An internal error occurred.',
          true,
          isDbConfigErr ? '/' : '/dashboard'
        ),
        isDbConfigErr ? 503 : 500
      );
    }
}

export function startWebServer() {
  const cfgInit = getConfig();
  const server = http.createServer(handleWebRequest);

  server.listen(cfgInit.port, cfgInit.host, () => {
    console.log(`[${cfgInit.appName} Web] Listening on http://${cfgInit.host}:${cfgInit.port}${cfgInit.basePath}/`);
  });

  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  getDb()
    .then(() => startWebServer())
    .catch((err) => {
      console.error('Web server startup failed:', err);
      process.exit(1);
    });
}
