import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getConfig } from './env.mjs';

let instance = null;

function ensureColumn(db, table, col, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${definition};`);
  }
}

export function getDb() {
  if (instance) return instance;

  const cfg = getConfig();
  fs.mkdirSync(path.dirname(cfg.sqlitePath), { recursive: true });

  const db = new DatabaseSync(cfg.sqlitePath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      admin INTEGER NOT NULL DEFAULT 0,
      pfp TEXT NOT NULL DEFAULT '/assets/default-avatar.svg',
      banned TEXT DEFAULT NULL,
      twofactor INTEGER NOT NULL DEFAULT 0,
      googleAuthCode TEXT DEFAULT NULL,
      darkmode INTEGER NOT NULL DEFAULT 0,
      expiry INTEGER DEFAULT NULL,
      discord_id TEXT DEFAULT NULL,
      recovery_key TEXT DEFAULT NULL,
      notify_account INTEGER NOT NULL DEFAULT 1,
      notify_verify INTEGER NOT NULL DEFAULT 1,
      notify_security INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner TEXT NOT NULL,
      name TEXT NOT NULL,
      client_id TEXT NOT NULL,
      client_secret TEXT NOT NULL,
      bot_token TEXT NOT NULL,
      bot_username TEXT DEFAULT NULL,
      bot_avatar TEXT DEFAULT NULL,
      status TEXT NOT NULL DEFAULT 'unknown',
      last_error TEXT DEFAULT NULL,
      last_checked TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS servers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner TEXT NOT NULL,
      name TEXT NOT NULL,
      guildid TEXT DEFAULT NULL,
      roleid TEXT DEFAULT NULL,
      redirecturl TEXT DEFAULT NULL,
      pic TEXT NOT NULL DEFAULT '/assets/default-avatar.svg',
      vpncheck INTEGER NOT NULL DEFAULT 0,
      webhook TEXT DEFAULT NULL,
      banned TEXT DEFAULT NULL,
      bot_id INTEGER DEFAULT NULL,
      category TEXT DEFAULT NULL,
      deleted_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(owner, name)
    );
    CREATE INDEX IF NOT EXISTS idx_servers_guildid ON servers(guildid);

    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userid TEXT NOT NULL,
      access_token TEXT NOT NULL,
      refresh_token TEXT NOT NULL,
      server TEXT NOT NULL,
      ip TEXT DEFAULT NULL,
      discord_username TEXT DEFAULT NULL,
      discord_avatar TEXT DEFAULT NULL,
      email TEXT DEFAULT NULL,
      country TEXT DEFAULT 'Unknown',
      authorized INTEGER NOT NULL DEFAULT 1,
      verified_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(userid, server)
    );
    CREATE INDEX IF NOT EXISTS idx_members_server ON members(server);

    CREATE TABLE IF NOT EXISTS blacklist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user TEXT NOT NULL,
      ip TEXT NOT NULL,
      server TEXT NOT NULL,
      reason TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_blacklist_server ON blacklist(server, user, ip);

    CREATE TABLE IF NOT EXISTS banned (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      server TEXT NOT NULL UNIQUE,
      reason TEXT DEFAULT NULL,
      banned_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner TEXT NOT NULL,
      server_id INTEGER DEFAULT NULL,
      guildid TEXT DEFAULT NULL,
      event_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      meta_json TEXT DEFAULT NULL,
      count_value INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_audit_owner ON audit_logs(owner, created_at);

    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner TEXT NOT NULL,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL UNIQUE,
      last_used_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS errors (
      ID INTEGER PRIMARY KEY AUTOINCREMENT,
      Name TEXT NOT NULL,
      Location TEXT NOT NULL,
      Reason TEXT NOT NULL,
      ErrorTime TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      sid TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe migrations for databases created with v2.0 initial schema
  ensureColumn(db, 'users', 'discord_id', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'users', 'recovery_key', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'users', 'notify_account', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'users', 'notify_verify', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'users', 'notify_security', 'INTEGER NOT NULL DEFAULT 1');

  ensureColumn(db, 'servers', 'bot_id', 'INTEGER DEFAULT NULL');
  ensureColumn(db, 'servers', 'category', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'deleted_at', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'custom_emoji', "TEXT DEFAULT '🛡️'");
  ensureColumn(db, 'servers', 'display_name', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'verify_action', "TEXT NOT NULL DEFAULT 'give'");
  ensureColumn(db, 'servers', 'banner_url', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'verify_bio', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'accent_color', "TEXT NOT NULL DEFAULT '#4f46e5'");
  ensureColumn(db, 'servers', 'button_text', "TEXT NOT NULL DEFAULT 'Verify with Discord'");
  ensureColumn(db, 'servers', 'social_links_json', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'min_account_age_days', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'servers', 'require_captcha', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'servers', 'close_on_complete', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'servers', 'block_mobile', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'servers', 'remove_unauth_role', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'servers', 'block_scammers', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'servers', 'alt_detect', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'servers', 'no_role_alts', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'servers', 'firewall_mode', "TEXT NOT NULL DEFAULT 'off'");
  ensureColumn(db, 'servers', 'firewall_countries', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'servers', 'verify_panel_title', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'verify_panel_desc', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'verify_panel_color', "TEXT NOT NULL DEFAULT '#4f46e5'");
  ensureColumn(db, 'servers', 'verify_log_template', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'auto_pull_guild_id', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'deletion_alert', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'servers', 'welcome_dm', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'servers', 'reminder_seconds', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'servers', 'gateway_guild_id', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'notify_verify_role_id', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'servers', 'notify_block_role_id', 'TEXT DEFAULT NULL');

  ensureColumn(db, 'members', 'discord_username', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'members', 'discord_avatar', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'members', 'email', 'TEXT DEFAULT NULL');
  ensureColumn(db, 'members', 'country', "TEXT DEFAULT 'Unknown'");
  ensureColumn(db, 'members', 'authorized', 'INTEGER NOT NULL DEFAULT 1');

  instance = db;
  return db;
}

export function cleanExpiredSessions() {
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}

export function addAuditLog(owner, eventType, summary, { serverId = null, guildid = null, countValue = 1, meta = null } = {}) {
  try {
    const db = getDb();
    db.prepare(
      'INSERT INTO audit_logs (owner, server_id, guildid, event_type, summary, count_value, meta_json) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(owner, serverId, guildid ? String(guildid) : null, eventType, summary, countValue, meta ? JSON.stringify(meta) : null);
  } catch {
    // Non-fatal audit log failure
  }
}
