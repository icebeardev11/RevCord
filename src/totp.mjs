import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function createSecret(length = 16) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += BASE32_ALPHABET[bytes[i] % BASE32_ALPHABET.length];
  }
  return out;
}

function base32Decode(secret) {
  const cleaned = String(secret || '')
    .toUpperCase()
    .replace(/=+$/, '')
    .replace(/\s+/g, '');
  let bits = '';
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) return Buffer.alloc(0);
    bits += idx.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

export function getTotpCode(secret, timeSlice = Math.floor(Date.now() / 1000 / 30)) {
  const key = base32Decode(secret);
  if (key.length === 0) return '';
  const timeBuf = Buffer.alloc(8);
  timeBuf.writeBigUInt64BE(BigInt(timeSlice));
  const hmac = crypto.createHmac('sha1', key).update(timeBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret, code, discrepancy = 2) {
  const cleanCode = String(code || '').trim();
  if (!/^\d{6}$/.test(cleanCode) || !secret) return false;
  const currentSlice = Math.floor(Date.now() / 1000 / 30);
  for (let i = -discrepancy; i <= discrepancy; i++) {
    const expected = getTotpCode(secret, currentSlice + i);
    if (expected.length === 6 && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(cleanCode))) {
      return true;
    }
  }
  return false;
}

export function getOtpAuthUri(username, secret, issuer = 'RevCord') {
  const label = encodeURIComponent(`${issuer}:${username}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${encodeURIComponent(issuer)}`;
}

export function getQrCodeUrl(username, secret, issuer = 'RevCord') {
  const otpUri = getOtpAuthUri(username, secret, issuer);
  return `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(otpUri)}`;
}
