import crypto from 'node:crypto';
import { getDb } from './db.mjs';
import { hashPassword } from './security.mjs';

const PROVIDER_COL = {
  discord: 'discord_id',
  google: 'google_id',
  apple: 'apple_id',
};

function toBase64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function decodeJwtPayload(jwtToken) {
  const parts = String(jwtToken || '').split('.');
  if (parts.length < 2) return null;
  const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  try {
    return JSON.parse(Buffer.from(b64 + pad, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

async function readSettingMap() {
  try {
    const db = await getDb();
    const rows = await db.all('SELECT key, value FROM app_settings');
    const out = {};
    for (const r of rows) out[r.key] = r.value;
    return out;
  } catch {
    return {};
  }
}

/**
 * Resolve effective Discord, Google, and Apple OAuth settings from DB overrides and env config.
 */
export async function getEffectiveAuthProviders(cfg) {
  const s = await readSettingMap();
  const base = cfg.basePath || '';

  const discordClientId = s.oauth_discord_client_id || cfg.clientId || '';
  const discordClientSecret = s.oauth_discord_client_secret || cfg.clientSecret || '';
  const googleClientId = s.oauth_google_client_id || cfg.googleClientId || '';
  const googleClientSecret = s.oauth_google_client_secret || cfg.googleClientSecret || '';
  const appleClientId = s.oauth_apple_client_id || cfg.appleClientId || '';
  const appleTeamId = s.oauth_apple_team_id || cfg.appleTeamId || '';
  const appleKeyId = s.oauth_apple_key_id || cfg.appleKeyId || '';
  const applePrivateKey = s.oauth_apple_private_key || cfg.applePrivateKey || '';

  return {
    discord: {
      enabled: Boolean(discordClientId && discordClientSecret),
      clientId: discordClientId,
      clientSecret: discordClientSecret,
      redirectUri: `${cfg.appUrl}${base}/auth/`,
    },
    google: {
      enabled: Boolean(googleClientId && googleClientSecret),
      clientId: googleClientId,
      clientSecret: googleClientSecret,
      redirectUri: `${cfg.appUrl}${base}/auth/google/callback`,
    },
    apple: {
      enabled: Boolean(appleClientId && appleTeamId && appleKeyId && applePrivateKey),
      clientId: appleClientId,
      teamId: appleTeamId,
      keyId: appleKeyId,
      privateKey: applePrivateKey,
      redirectUri: `${cfg.appUrl}${base}/auth/apple/callback`,
    },
  };
}

/**
 * Return safe non-secret OAuth provider configuration for UI forms and login views.
 */
export async function getPublicAuthProvidersStatus(cfg) {
  const p = await getEffectiveAuthProviders(cfg);
  return {
    discord: {
      enabled: p.discord.enabled,
      clientId: p.discord.clientId,
      hasSecret: Boolean(p.discord.clientSecret),
      redirectUri: p.discord.redirectUri,
    },
    google: {
      enabled: p.google.enabled,
      clientId: p.google.clientId,
      hasSecret: Boolean(p.google.clientSecret),
      redirectUri: p.google.redirectUri,
    },
    apple: {
      enabled: p.apple.enabled,
      clientId: p.apple.clientId,
      teamId: p.apple.teamId,
      keyId: p.apple.keyId,
      hasPrivateKey: Boolean(p.apple.privateKey),
      redirectUri: p.apple.redirectUri,
    },
  };
}

/**
 * Persist admin OAuth provider credentials in app_settings, keeping blank secrets unchanged.
 */
export async function saveAuthProvidersSettings(input) {
  const db = await getDb();
  const existing = await readSettingMap();
  const upsertSql = `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`;

  const pairs = {
    oauth_discord_client_id: String(input.discord_client_id || '').trim(),
    oauth_discord_client_secret: input.discord_client_secret
      ? String(input.discord_client_secret).trim()
      : (existing.oauth_discord_client_secret || ''),
    oauth_google_client_id: String(input.google_client_id || '').trim(),
    oauth_google_client_secret: input.google_client_secret
      ? String(input.google_client_secret).trim()
      : (existing.oauth_google_client_secret || ''),
    oauth_apple_client_id: String(input.apple_client_id || '').trim(),
    oauth_apple_team_id: String(input.apple_team_id || '').trim(),
    oauth_apple_key_id: String(input.apple_key_id || '').trim(),
    oauth_apple_private_key: input.apple_private_key
      ? String(input.apple_private_key).trim()
      : (existing.oauth_apple_private_key || ''),
  };

  for (const [k, v] of Object.entries(pairs)) {
    await db.run(upsertSql, k, v);
  }
}

/**
 * Issue a single-use HMAC-signed OAuth state token persisted in sessions (safe for Apple cross-site POST).
 */
export async function issueOAuthState(db, secret, provider, meta = {}) {
  const nonce = crypto.randomBytes(16).toString('hex');
  const sig = crypto
    .createHmac('sha256', String(secret || 'fallback'))
    .update(`${provider}:${nonce}`)
    .digest('hex')
    .slice(0, 32);
  const stateKey = `oauth_${provider}_${nonce}`;
  await db.run(
    'INSERT INTO sessions (sid, data, expires_at) VALUES (?, ?, ?)',
    stateKey,
    JSON.stringify({
      provider,
      pendingTeamInvite: meta.pendingTeamInvite || null,
      linkUser: meta.linkUser || null,
    }),
    Date.now() + 10 * 60 * 1000
  );
  return `${nonce}.${sig}`;
}

/**
 * Validate HMAC signature and atomically consume the single-use OAuth state record.
 */
export async function consumeOAuthState(db, secret, provider, state) {
  const raw = String(state || '').trim();
  const dot = raw.indexOf('.');
  if (dot <= 0) return { ok: false };
  const nonce = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!/^[a-f0-9]{32}$/.test(nonce)) return { ok: false };

  const expected = crypto
    .createHmac('sha256', String(secret || 'fallback'))
    .update(`${provider}:${nonce}`)
    .digest('hex')
    .slice(0, 32);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return { ok: false };
  }

  const stateKey = `oauth_${provider}_${nonce}`;
  const row = await db.get('SELECT data, expires_at FROM sessions WHERE sid = ?', stateKey);
  await db.run('DELETE FROM sessions WHERE sid = ?', stateKey);
  if (!row || Number(row.expires_at) <= Date.now()) {
    return { ok: false };
  }

  try {
    const parsed = JSON.parse(row.data);
    if (parsed.provider !== provider) return { ok: false };
    return {
      ok: true,
      pendingTeamInvite: parsed.pendingTeamInvite || null,
      linkUser: parsed.linkUser || null,
    };
  } catch {
    return { ok: false };
  }
}

/**
 * Generate an Apple Sign In ES256 client_secret JWT from the configured .p8 private key.
 */
export function buildAppleClientSecret({ clientId, teamId, keyId, privateKey }) {
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      iss: teamId,
      iat: now,
      exp: now + 300,
      aud: 'https://appleid.apple.com',
      sub: clientId,
    })
  );
  const signingInput = `${header}.${payload}`;
  const normalizedPem = String(privateKey || '').replace(/\\n/g, '\n').trim();
  const signature = crypto
    .createSign('SHA256')
    .update(signingInput)
    .end()
    .sign({ key: normalizedPem, dsaEncoding: 'ieee-p1363' });
  return `${signingInput}.${toBase64Url(signature)}`;
}

/**
 * Exchange Google OAuth2 authorization code and fetch verified OpenID Connect user info.
 */
export async function exchangeGoogleCode({ clientId, clientSecret, redirectUri, code }) {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }).toString(),
    signal: AbortSignal.timeout(12000),
  });
  const tokenJson = await tokenRes.json().catch(() => null);
  if (!tokenRes.ok || !tokenJson?.access_token) {
    return { ok: false, error: tokenJson?.error_description || tokenJson?.error || 'Google token exchange failed.' };
  }

  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    signal: AbortSignal.timeout(12000),
  });
  const profile = await infoRes.json().catch(() => null);
  if (!infoRes.ok || !profile?.sub) {
    return { ok: false, error: 'Could not read Google user profile.' };
  }

  return {
    ok: true,
    id: String(profile.sub),
    email: String(profile.email || '').trim(),
    emailVerified: profile.email_verified !== false,
    name: String(profile.name || profile.given_name || profile.email?.split('@')[0] || 'google_user'),
    avatarUrl: String(profile.picture || ''),
  };
}

/**
 * Exchange Apple Sign In authorization code via ES256 client_secret and extract identity claims.
 */
export async function exchangeAppleCode({ clientId, teamId, keyId, privateKey, redirectUri, code, userJson = '' }) {
  let clientSecret = '';
  try {
    clientSecret = buildAppleClientSecret({ clientId, teamId, keyId, privateKey });
  } catch (err) {
    return { ok: false, error: `Invalid Apple .p8 private key: ${err?.message || 'sign error'}` };
  }

  const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    }).toString(),
    signal: AbortSignal.timeout(12000),
  });
  const tokenJson = await tokenRes.json().catch(() => null);
  if (!tokenRes.ok || !tokenJson?.id_token) {
    return { ok: false, error: tokenJson?.error_description || tokenJson?.error || 'Apple authentication failed.' };
  }

  const claims = decodeJwtPayload(tokenJson.id_token);
  if (!claims?.sub) {
    return { ok: false, error: 'Could not decode Apple identity token.' };
  }

  let parsedName = '';
  if (userJson) {
    try {
      const u = JSON.parse(String(userJson));
      const full = [u?.name?.firstName, u?.name?.lastName].filter(Boolean).join(' ').trim();
      if (full) parsedName = full;
    } catch {
      // Optional first-auth metadata
    }
  }

  const email = String(claims.email || '').trim();
  const emailVerified = claims.email_verified === true || claims.email_verified === 'true';

  return {
    ok: true,
    id: String(claims.sub),
    email,
    emailVerified,
    name: parsedName || (email ? email.split('@')[0] : 'apple_user'),
    avatarUrl: '',
  };
}

/**
 * Find, link, or provision an account for any OAuth provider cleanly without duplicating lookup logic.
 */
export async function findOrCreateOAuthUser(
  db,
  { provider, providerId, email = '', emailVerified = true, displayName = '', avatarUrl = '', linkToUsername = null }
) {
  const idCol = PROVIDER_COL[provider];
  if (!idCol) return { ok: false, error: 'Unsupported OAuth provider.' };

  if (linkToUsername) {
    const taken = await db.get(`SELECT id, username FROM users WHERE "${idCol}" = ?`, providerId);
    if (taken && taken.username.toLowerCase() !== linkToUsername.toLowerCase()) {
      return { ok: false, error: `This ${provider} account is already linked to another ${linkToUsername ? 'RevCord ' : ''}user.` };
    }
    await db.run(`UPDATE users SET "${idCol}" = ? WHERE LOWER(username) = LOWER(?)`, providerId, linkToUsername);
    const updated = await db.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', linkToUsername);
    return { ok: true, user: updated, linked: true };
  }

  let user = await db.get(`SELECT * FROM users WHERE "${idCol}" = ?`, providerId);
  if (!user && email && emailVerified) {
    user = await db.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', email);
    if (user) {
      await db.run(`UPDATE users SET "${idCol}" = ? WHERE id = ?`, providerId, user.id);
      if (avatarUrl && user.pfp === '/assets/default-avatar.svg') {
        await db.run('UPDATE users SET pfp = ? WHERE id = ?', avatarUrl, user.id);
      }
      user = await db.get('SELECT * FROM users WHERE id = ?', user.id);
    }
  }

  let created = false;
  if (!user) {
    const count = (await db.get('SELECT COUNT(*) AS cnt FROM users')).cnt;
    const isFirst = count === 0;
    let baseUn = String(displayName || `${provider}_user`).replace(/[^A-Za-z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 24) || `${provider}_user`;
    if (baseUn.length < 3) baseUn = `${provider.slice(0, 3)}_${baseUn}`;
    let candUn = baseUn;
    let suffix = 1;
    while (await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', candUn)) {
      candUn = `${baseUn.slice(0, 20)}_${suffix++}`;
    }

    const safeEmail = email || `${providerId}@${provider}.oauth.local`;
    const recKey = 'RC-' + crypto.randomBytes(12).toString('hex').toUpperCase();
    const pfp = avatarUrl || '/assets/default-avatar.svg';

    await db.run(
      `INSERT INTO users (username, email, password, role, admin, pfp, "${idCol}", recovery_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      candUn,
      safeEmail,
      hashPassword(crypto.randomBytes(24).toString('hex')),
      isFirst ? 'admin' : 'member',
      isFirst ? 1 : 0,
      pfp,
      providerId,
      recKey
    );
    user = await db.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', candUn);
    created = true;
  }

  if (user?.banned != null && String(user.banned).trim() !== '') {
    return { ok: false, error: `Account banned: ${user.banned}` };
  }

  return { ok: true, user, created };
}
