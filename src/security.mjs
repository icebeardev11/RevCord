import crypto from 'node:crypto';
import { getDb } from './db.mjs';

export function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isAdminUser(user) {
  if (!user) return false;
  return user.admin === true || Number(user.admin) === 1;
}

export function sanitize(val) {
  if (val === null || val === undefined) return null;
  const cleaned = String(val).replace(/<[^>]*>/g, '').trim();
  return cleaned === '' ? null : cleaned;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const storedBuf = Buffer.from(hex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function isValidHttpUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidIp(ip) {
  if (!ip || typeof ip !== 'string') return false;
  // IPv4 or IPv6 basic validation
  const ipv4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
  const ipv6 = /^[0-9a-fA-F:]+$/;
  return ipv4.test(ip) || (ip.includes(':') && ipv6.test(ip));
}

export function getClientIp(req, useCloudflare = false) {
  if (useCloudflare) {
    const cf = String(req.headers['cf-connecting-ip'] || '').trim();
    if (isValidIp(cf)) return cf;
  }
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (isValidIp(xff)) return xff;
  const xReal = String(req.headers['x-real-ip'] || '').trim();
  if (isValidIp(xReal)) return xReal;
  const remote = String(req.socket?.remoteAddress || '0.0.0.0').replace(/^::ffff:/, '');
  return isValidIp(remote) ? remote : '0.0.0.0';
}

export function ensureCsrf(sess) {
  if (!sess.csrfToken) {
    sess.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return sess.csrfToken;
}

export function csrfField(sess) {
  return `<input type="hidden" name="csrf_token" value="${esc(ensureCsrf(sess))}">`;
}

export function verifyCsrf(sess, body) {
  const posted = String(body?.csrf_token || '');
  const stored = String(sess?.csrfToken || '');
  if (!posted || !stored || posted.length !== stored.length) return false;
  return crypto.timingSafeEqual(Buffer.from(posted), Buffer.from(stored));
}

export async function verifyRecaptcha(secretKey, token) {
  if (!secretKey) return true;
  if (!token) return false;
  try {
    const params = new URLSearchParams({ secret: secretKey, response: token });
    const res = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json();
    return Boolean(data?.success && (data?.score ?? 0) >= 0.5);
  } catch {
    return false;
  }
}

export async function sendWebhook(webhookUrl, content, username = 'RevCord Logs', embeds = null) {
  if (!isValidHttpUrl(webhookUrl)) return;
  try {
    const payload = embeds ? { username, embeds } : { username, content };
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Non-fatal webhook failure
  }
}

export async function logError(name, location, reason) {
  try {
    const db = await getDb();
    await db.run(
      'INSERT INTO errors ("Name", "Location", "Reason") VALUES (?, ?, ?)',
      String(name || 'Error').slice(0, 255),
      String(location || 'RevCord').slice(0, 255),
      String(reason || 'Unknown error')
    );
  } catch {
    // Ignore DB logging failure
  }
}
