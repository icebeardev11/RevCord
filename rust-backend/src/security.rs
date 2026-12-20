use axum::http::HeaderMap;
use hmac::{Hmac, Mac};
use rand::RngCore;
use scrypt::{scrypt, Params};
use sha2::{Digest, Sha256};
use std::net::IpAddr;

type HmacSha256 = Hmac<Sha256>;

/// Constant-time comparison using SHA-256 digests so length differences don't leak.
pub fn constant_time_eq(a: &str, b: &str) -> bool {
    let ha = Sha256::digest(a.as_bytes());
    let hb = Sha256::digest(b.as_bytes());
    let mut diff = 0u8;
    for (x, y) in ha.iter().zip(hb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

pub fn sign_session_id(sid: &str, secret: &str) -> String {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC accepts any key size");
    mac.update(sid.as_bytes());
    hex::encode(mac.finalize().into_bytes())
}

pub fn verify_signed_cookie(raw_cookie: &str, secret: &str) -> Option<String> {
    let (sid, sig) = raw_cookie.split_once('.')?;
    if sid.is_empty() || sig.is_empty() {
        return None;
    }
    let expected = sign_session_id(sid, secret);
    if constant_time_eq(sig, &expected) {
        Some(sid.to_string())
    } else {
        None
    }
}

pub fn extract_cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    let raw = headers.get(axum::http::header::COOKIE)?.to_str().ok()?;
    for part in raw.split(';') {
        if let Some((k, v)) = part.trim().split_once('=') {
            if k.trim() == name {
                return Some(v.trim().to_string());
            }
        }
    }
    None
}

/// Extract real client IP behind Cloudflare / Vercel / reverse proxies.
pub fn get_client_ip(headers: &HeaderMap, use_cloudflare: bool) -> String {
    if use_cloudflare {
        if let Some(v) = headers.get("cf-connecting-ip").and_then(|h| h.to_str().ok()) {
            let trimmed = v.trim();
            if trimmed.parse::<IpAddr>().is_ok() {
                return trimmed.to_string();
            }
        }
    }
    if let Some(xff) = headers.get("x-forwarded-for").and_then(|h| h.to_str().ok()) {
        if let Some(first) = xff.split(',').next() {
            let trimmed = first.trim();
            if trimmed.parse::<IpAddr>().is_ok() {
                return trimmed.to_string();
            }
        }
    }
    if let Some(real) = headers.get("x-real-ip").and_then(|h| h.to_str().ok()) {
        let trimmed = real.trim();
        if trimmed.parse::<IpAddr>().is_ok() {
            return trimmed.to_string();
        }
    }
    "0.0.0.0".to_string()
}

pub fn random_hex(bytes: usize) -> String {
    let mut buf = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut buf);
    hex::encode(buf)
}

/// Compatible with Node.js `crypto.scryptSync(pw, salt, 64)` (`scrypt:<salt_hex>:<derived_hex>`).
pub fn verify_scrypt_password(password: &str, stored_hash: &str) -> bool {
    let mut parts = stored_hash.split(':');
    let (Some("scrypt"), Some(salt_hex), Some(derived_hex), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return false;
    };

    // Node default scrypt params: N=16384 (log_n=14), r=8, p=1, len=64
    let Ok(params) = Params::new(14, 8, 1, 64) else {
        return false;
    };
    let mut output = [0u8; 64];
    if scrypt(password.as_bytes(), salt_hex.as_bytes(), &params, &mut output).is_err() {
        return false;
    }
    constant_time_eq(&hex::encode(output), derived_hex)
}
