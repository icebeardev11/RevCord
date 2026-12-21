import fs from 'node:fs';
import path from 'node:path';
import { getConfig, getDatabaseUrl } from './env.mjs';

let instance = null;
let initPromise = null;

const SERIAL_INSERT_TABLES = new Set([
  'users',
  'bots',
  'servers',
  'members',
  'blacklist',
  'banned',
  'audit_logs',
  'api_keys',
  'password_resets',
  'team_members',
  'backups',
  'magic_links',
  'market_listings',
  'market_orders',
  'market_payouts'
]);

const USER_EXTRA_COLS = [
  ['discord_id', 'TEXT DEFAULT NULL'],
  ['google_id', 'TEXT DEFAULT NULL'],
  ['apple_id', 'TEXT DEFAULT NULL'],
  ['recovery_key', 'TEXT DEFAULT NULL'],
  ['notify_account', 'INTEGER NOT NULL DEFAULT 1'],
  ['notify_verify', 'INTEGER NOT NULL DEFAULT 1'],
  ['notify_security', 'INTEGER NOT NULL DEFAULT 1'],
  ['market_balance', 'DOUBLE PRECISION NOT NULL DEFAULT 0'],
  ['ltc_payout_address', 'TEXT DEFAULT NULL']
];

const SERVER_EXTRA_COLS = [
  ['bot_id', 'INTEGER DEFAULT NULL'],
  ['category', 'TEXT DEFAULT NULL'],
  ['deleted_at', 'TEXT DEFAULT NULL'],
  ['custom_emoji', "TEXT DEFAULT '🛡️'"],
  ['display_name', 'TEXT DEFAULT NULL'],
  ['verify_action', "TEXT NOT NULL DEFAULT 'give'"],
  ['banner_url', 'TEXT DEFAULT NULL'],
  ['verify_bio', 'TEXT DEFAULT NULL'],
  ['accent_color', "TEXT NOT NULL DEFAULT '#4f46e5'"],
  ['button_text', "TEXT NOT NULL DEFAULT 'Verify with Discord'"],
  ['social_links_json', 'TEXT DEFAULT NULL'],
  ['min_account_age_days', 'INTEGER NOT NULL DEFAULT 0'],
  ['require_captcha', 'INTEGER NOT NULL DEFAULT 0'],
  ['close_on_complete', 'INTEGER NOT NULL DEFAULT 0'],
  ['block_mobile', 'INTEGER NOT NULL DEFAULT 0'],
  ['remove_unauth_role', 'INTEGER NOT NULL DEFAULT 0'],
  ['block_scammers', 'INTEGER NOT NULL DEFAULT 1'],
  ['alt_detect', 'INTEGER NOT NULL DEFAULT 0'],
  ['no_role_alts', 'INTEGER NOT NULL DEFAULT 0'],
  ['firewall_mode', "TEXT NOT NULL DEFAULT 'off'"],
  ['firewall_countries', "TEXT NOT NULL DEFAULT ''"],
  ['verify_panel_title', 'TEXT DEFAULT NULL'],
  ['verify_panel_desc', 'TEXT DEFAULT NULL'],
  ['verify_panel_color', "TEXT NOT NULL DEFAULT '#4f46e5'"],
  ['verify_log_template', 'TEXT DEFAULT NULL'],
  ['auto_pull_guild_id', 'TEXT DEFAULT NULL'],
  ['deletion_alert', 'INTEGER NOT NULL DEFAULT 0'],
  ['welcome_dm', 'INTEGER NOT NULL DEFAULT 0'],
  ['reminder_seconds', 'INTEGER NOT NULL DEFAULT 0'],
  ['gateway_guild_id', 'TEXT DEFAULT NULL'],
  ['notify_verify_role_id', 'TEXT DEFAULT NULL'],
  ['notify_block_role_id', 'TEXT DEFAULT NULL'],
  ['verify_password', 'TEXT DEFAULT NULL'],
  ['kick_deauthorized', 'INTEGER NOT NULL DEFAULT 0'],
  ['collect_email', 'INTEGER NOT NULL DEFAULT 1'],
  ['auto_backup_enabled', 'INTEGER NOT NULL DEFAULT 0'],
  ['auto_backup_interval', "TEXT NOT NULL DEFAULT 'daily'"],
  ['last_backup_at', 'TEXT DEFAULT NULL']
];

const MEMBER_EXTRA_COLS = [
  ['discord_username', 'TEXT DEFAULT NULL'],
  ['discord_avatar', 'TEXT DEFAULT NULL'],
  ['email', 'TEXT DEFAULT NULL'],
  ['country', "TEXT DEFAULT 'Unknown'"],
  ['authorized', 'INTEGER NOT NULL DEFAULT 1'],
  ['device_hash', 'TEXT DEFAULT NULL'],
  ['user_agent', 'TEXT DEFAULT NULL'],
  ['nitro_type', 'TEXT DEFAULT NULL']
];

const BLACKLIST_EXTRA_COLS = [
  ['country', 'TEXT DEFAULT NULL']
];

const MARKET_ORDER_EXTRA_COLS = [
  ['expected_ltc', 'DOUBLE PRECISION NOT NULL DEFAULT 0'],
  ['received_ltc', 'DOUBLE PRECISION NOT NULL DEFAULT 0'],
  ['confirmations', 'INTEGER NOT NULL DEFAULT 0'],
  ['pull_job_id', 'TEXT DEFAULT NULL']
];

const PULL_JOB_EXTRA_COLS = [
  ['failed', 'INTEGER NOT NULL DEFAULT 0'],
  ['max_guilds', 'INTEGER NOT NULL DEFAULT 0'],
  ['log_json', "TEXT NOT NULL DEFAULT '[]'"]
];

function normalizeParams(params) {
  return params.map((v) => (v === undefined ? null : v));
}

function buildSchemaSql(isPg) {
  const pk = isPg ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const bigInt = isPg ? 'BIGINT' : 'INTEGER';
  const nocase = isPg ? '' : ' COLLATE NOCASE';
  const nowUtc = isPg
    ? "to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')"
    : "datetime('now')";

  return `
    CREATE TABLE IF NOT EXISTS users (
      id ${pk},
      username TEXT NOT NULL UNIQUE${nocase},
      email TEXT NOT NULL UNIQUE${nocase},
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      admin INTEGER NOT NULL DEFAULT 0,
      pfp TEXT NOT NULL DEFAULT '/assets/default-avatar.svg',
      banned TEXT DEFAULT NULL,
      twofactor INTEGER NOT NULL DEFAULT 0,
      "googleAuthCode" TEXT DEFAULT NULL,
      darkmode INTEGER NOT NULL DEFAULT 0,
      expiry ${bigInt} DEFAULT NULL,
      discord_id TEXT DEFAULT NULL,
      google_id TEXT DEFAULT NULL,
      apple_id TEXT DEFAULT NULL,
      recovery_key TEXT DEFAULT NULL,
      notify_account INTEGER NOT NULL DEFAULT 1,
      notify_verify INTEGER NOT NULL DEFAULT 1,
      notify_security INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (${nowUtc})
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username));
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));

    CREATE TABLE IF NOT EXISTS bots (
      id ${pk},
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
      created_at TEXT NOT NULL DEFAULT (${nowUtc})
    );

    CREATE TABLE IF NOT EXISTS servers (
      id ${pk},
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
      created_at TEXT NOT NULL DEFAULT (${nowUtc}),
      UNIQUE(owner, name)
    );
    CREATE INDEX IF NOT EXISTS idx_servers_guildid ON servers(guildid);

    CREATE TABLE IF NOT EXISTS members (
      id ${pk},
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
      verified_at TEXT NOT NULL DEFAULT (${nowUtc}),
      UNIQUE(userid, server)
    );
    CREATE INDEX IF NOT EXISTS idx_members_server ON members(server);

    CREATE TABLE IF NOT EXISTS blacklist (
      id ${pk},
      "user" TEXT NOT NULL,
      ip TEXT NOT NULL,
      server TEXT NOT NULL,
      reason TEXT DEFAULT NULL,
      country TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (${nowUtc})
    );
    CREATE INDEX IF NOT EXISTS idx_blacklist_server ON blacklist(server, "user", ip);

    CREATE TABLE IF NOT EXISTS banned (
      id ${pk},
      server TEXT NOT NULL UNIQUE,
      reason TEXT DEFAULT NULL,
      banned_at TEXT NOT NULL DEFAULT (${nowUtc})
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id ${pk},
      owner TEXT NOT NULL,
      server_id INTEGER DEFAULT NULL,
      guildid TEXT DEFAULT NULL,
      event_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      meta_json TEXT DEFAULT NULL,
      count_value INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (${nowUtc})
    );
    CREATE INDEX IF NOT EXISTS idx_audit_owner ON audit_logs(owner, created_at);

    CREATE TABLE IF NOT EXISTS api_keys (
      id ${pk},
      owner TEXT NOT NULL,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL UNIQUE,
      last_used_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (${nowUtc})
    );

    CREATE TABLE IF NOT EXISTS errors (
      "ID" ${pk},
      "Name" TEXT NOT NULL,
      "Location" TEXT NOT NULL,
      "Reason" TEXT NOT NULL,
      "ErrorTime" TEXT NOT NULL DEFAULT (${nowUtc})
    );

    CREATE TABLE IF NOT EXISTS sessions (
      sid TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      expires_at ${bigInt} NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (${nowUtc})
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id ${pk},
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at ${bigInt} NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (${nowUtc})
    );

    CREATE TABLE IF NOT EXISTS pull_jobs (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      server_id INTEGER NOT NULL,
      processed INTEGER NOT NULL DEFAULT 0,
      restored INTEGER NOT NULL DEFAULT 0,
      skipped INTEGER NOT NULL DEFAULT 0,
      deauthorized INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL DEFAULT 0,
      done INTEGER NOT NULL DEFAULT 0,
      aborted INTEGER NOT NULL DEFAULT 0,
      ok INTEGER NOT NULL DEFAULT 0,
      error TEXT DEFAULT NULL,
      last_error TEXT DEFAULT NULL,
      updated_at ${bigInt} NOT NULL
    );

    CREATE TABLE IF NOT EXISTS team_members (
      id ${pk},
      owner TEXT NOT NULL,
      member_username TEXT DEFAULT NULL,
      member_email TEXT NOT NULL,
      invite_token_hash TEXT NOT NULL UNIQUE,
      role_label TEXT NOT NULL DEFAULT 'Staff',
      server_ids_json TEXT NOT NULL DEFAULT '"*"',
      can_pull INTEGER NOT NULL DEFAULT 1,
      can_ban INTEGER NOT NULL DEFAULT 0,
      can_manage_settings INTEGER NOT NULL DEFAULT 0,
      can_view_pii INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (${nowUtc})
    );
    CREATE INDEX IF NOT EXISTS idx_team_owner ON team_members(owner);
    CREATE INDEX IF NOT EXISTS idx_team_member ON team_members(member_username);

    CREATE TABLE IF NOT EXISTS backups (
      id ${pk},
      owner TEXT NOT NULL,
      label TEXT NOT NULL,
      server_count INTEGER NOT NULL DEFAULT 0,
      member_count INTEGER NOT NULL DEFAULT 0,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (${nowUtc})
    );
    CREATE INDEX IF NOT EXISTS idx_backups_owner ON backups(owner, created_at);

    CREATE TABLE IF NOT EXISTS magic_links (
      id ${pk},
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at ${bigInt} NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (${nowUtc})
    );

    CREATE TABLE IF NOT EXISTS market_listings (
      id ${pk},
      owner TEXT NOT NULL,
      server_id INTEGER NOT NULL,
      guildid TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Gaming',
      price_per_100 DOUBLE PRECISION NOT NULL,
      min_qty INTEGER NOT NULL DEFAULT 100,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (${nowUtc})
    );
    CREATE INDEX IF NOT EXISTS idx_market_listings_owner ON market_listings(owner);
    CREATE INDEX IF NOT EXISTS idx_market_listings_status ON market_listings(status);

    CREATE TABLE IF NOT EXISTS market_orders (
      id ${pk},
      listing_id INTEGER NOT NULL,
      seller TEXT NOT NULL,
      buyer TEXT DEFAULT NULL,
      buyer_email TEXT DEFAULT NULL,
      target_guild_id TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      gross_usd DOUBLE PRECISION NOT NULL,
      fee_usd DOUBLE PRECISION NOT NULL,
      seller_net_usd DOUBLE PRECISION NOT NULL,
      tx_hash TEXT NOT NULL,
      expected_ltc DOUBLE PRECISION NOT NULL DEFAULT 0,
      received_ltc DOUBLE PRECISION NOT NULL DEFAULT 0,
      confirmations INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (${nowUtc}),
      approved_at TEXT DEFAULT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_market_orders_status ON market_orders(status);
    CREATE INDEX IF NOT EXISTS idx_market_orders_seller ON market_orders(seller);

    CREATE TABLE IF NOT EXISTS market_payouts (
      id ${pk},
      seller TEXT NOT NULL,
      ltc_address TEXT NOT NULL,
      amount_usd DOUBLE PRECISION NOT NULL,
      tx_hash TEXT DEFAULT NULL,
      paid_at TEXT NOT NULL DEFAULT (${nowUtc})
    );
    CREATE INDEX IF NOT EXISTS idx_market_payouts_seller ON market_payouts(seller);

    -- Hot composite indexes for instant counts, pull queues, marketplace & deauth scans
    CREATE INDEX IF NOT EXISTS idx_members_server_auth ON members(server, authorized);
    CREATE INDEX IF NOT EXISTS idx_members_userid ON members(userid);
    CREATE INDEX IF NOT EXISTS idx_servers_owner_active ON servers(owner, deleted_at);
  `;
}

function translateSqlForPg(sql) {
  let out = '';
  let idx = 0;
  let i = 0;
  const len = sql.length;
  const dtRegex = /^datetime\s*\(\s*'now'\s*\)/i;
  const pgNowExpr = "to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')";

  while (i < len) {
    const ch = sql[i];

    // Single-quoted SQL string literal (preserve contents verbatim)
    if (ch === "'") {
      let j = i + 1;
      while (j < len) {
        if (sql[j] === "'" && sql[j + 1] === "'") {
          j += 2;
        } else if (sql[j] === "'") {
          j++;
          break;
        } else {
          j++;
        }
      }
      out += sql.slice(i, j);
      i = j;
      continue;
    }

    // Double-quoted identifier
    if (ch === '"') {
      let j = i + 1;
      while (j < len && sql[j] !== '"') j++;
      if (j < len) j++;
      out += sql.slice(i, j);
      i = j;
      continue;
    }

    // Match SQLite datetime('now') outside string literals
    if ((ch === 'd' || ch === 'D') && (i === 0 || !/[a-zA-Z0-9_]/.test(sql[i - 1]))) {
      const m = sql.slice(i).match(dtRegex);
      if (m) {
        out += pgNowExpr;
        i += m[0].length;
        continue;
      }
    }

    // Convert positional ? placeholder to $1, $2, ...
    if (ch === '?') {
      idx += 1;
      out += `$${idx}`;
      i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function ensureSqliteColumn(rawDb, table, col, definition) {
  const cols = rawDb.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === col)) {
    rawDb.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${definition};`);
  }
}

async function createSqliteAdapter() {
  if (process.env.VERCEL) {
    throw new Error('PostgreSQL database is not attached yet. Connect Free Prisma/Neon Postgres in Vercel Storage (DATABASE_URL / POSTGRES_URL) and redeploy.');
  }
  const cfg = getConfig();
  fs.mkdirSync(path.dirname(cfg.sqlitePath), { recursive: true });

  const { DatabaseSync } = await import('node:sqlite');
  const rawDb = new DatabaseSync(cfg.sqlitePath);
  rawDb.exec('PRAGMA journal_mode = WAL;');
  rawDb.exec('PRAGMA busy_timeout = 5000;');
  rawDb.exec('PRAGMA foreign_keys = ON;');
  rawDb.exec(buildSchemaSql(false));

  for (const [col, def] of USER_EXTRA_COLS) ensureSqliteColumn(rawDb, 'users', col, def);
  for (const [col, def] of SERVER_EXTRA_COLS) ensureSqliteColumn(rawDb, 'servers', col, def);
  for (const [col, def] of MEMBER_EXTRA_COLS) ensureSqliteColumn(rawDb, 'members', col, def);
  for (const [col, def] of BLACKLIST_EXTRA_COLS) ensureSqliteColumn(rawDb, 'blacklist', col, def);
  for (const [col, def] of MARKET_ORDER_EXTRA_COLS) ensureSqliteColumn(rawDb, 'market_orders', col, def);
  for (const [col, def] of PULL_JOB_EXTRA_COLS) ensureSqliteColumn(rawDb, 'pull_jobs', col, def);

  return {
    isPg: false,
    async get(sql, ...params) {
      return rawDb.prepare(sql).get(...normalizeParams(params)) ?? undefined;
    },
    async all(sql, ...params) {
      return rawDb.prepare(sql).all(...normalizeParams(params));
    },
    async run(sql, ...params) {
      return rawDb.prepare(sql).run(...normalizeParams(params));
    },
    async exec(sql) {
      rawDb.exec(sql);
    },
    async close() {
      rawDb.close();
      instance = null;
      initPromise = null;
    }
  };
}

async function createPostgresAdapter(pgUrl) {
  const pgMod = await import('pg');
  const pg = pgMod.default || pgMod;
  const { attachDatabasePool } = await import('@vercel/functions');

  // Parse int8 (bigint/COUNT(*)) and numeric (SUM) as JS numbers for parity with SQLite
  pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
  pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));

function normalizePgConnectionString(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const mode = (u.searchParams.get('sslmode') || '').toLowerCase();
    if (mode === 'require' || mode === 'prefer' || mode === 'verify-ca') {
      u.searchParams.set('sslmode', 'verify-full');
    }
    return u.toString();
  } catch {
    return rawUrl;
  }
}

  const pool = new pg.Pool({
    connectionString: normalizePgConnectionString(pgUrl),
    max: 5
  });
  attachDatabasePool(pool);

  // Fast path: skip DDL once latest tables and columns exist; otherwise serialize with advisory lock
  const check = await pool.query(`
    SELECT
      to_regclass('public.backups') AS has_backups,
      to_regclass('public.team_members') AS has_teams,
      to_regclass('public.magic_links') AS has_magic,
      to_regclass('public.market_listings') AS has_market_listings,
      to_regclass('public.market_orders') AS has_market_orders,
      to_regclass('public.market_payouts') AS has_market_payouts,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'apple_id'
      ) AS has_user_oauth,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'ltc_payout_address'
      ) AS has_user_market,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'servers' AND column_name = 'auto_backup_enabled'
      ) AS has_srv_cols,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'blacklist' AND column_name = 'country'
      ) AS has_bl_cols,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'market_orders' AND column_name = 'pull_job_id'
      ) AS has_order_ltc_cols,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'pull_jobs' AND column_name = 'log_json'
      ) AS has_pull_log_cols
  `);
  const schemaOk = Boolean(check.rows[0]?.has_backups && check.rows[0]?.has_teams && check.rows[0]?.has_magic && check.rows[0]?.has_market_listings && check.rows[0]?.has_market_orders && check.rows[0]?.has_market_payouts && check.rows[0]?.has_user_oauth && check.rows[0]?.has_user_market && check.rows[0]?.has_srv_cols && check.rows[0]?.has_bl_cols && check.rows[0]?.has_order_ltc_cols && check.rows[0]?.has_pull_log_cols);
  if (!schemaOk) {
    const client = await pool.connect();
    try {
      await client.query('SELECT pg_advisory_lock(73829104)');
      await client.query(buildSchemaSql(true));
      const alterStmts = [
        ...USER_EXTRA_COLS.map(([col, def]) => `ALTER TABLE users ADD COLUMN IF NOT EXISTS "${col}" ${def};`),
        ...SERVER_EXTRA_COLS.map(([col, def]) => `ALTER TABLE servers ADD COLUMN IF NOT EXISTS "${col}" ${def};`),
        ...MEMBER_EXTRA_COLS.map(([col, def]) => `ALTER TABLE members ADD COLUMN IF NOT EXISTS "${col}" ${def};`),
        ...BLACKLIST_EXTRA_COLS.map(([col, def]) => `ALTER TABLE blacklist ADD COLUMN IF NOT EXISTS "${col}" ${def};`),
        ...MARKET_ORDER_EXTRA_COLS.map(([col, def]) => `ALTER TABLE market_orders ADD COLUMN IF NOT EXISTS "${col}" ${def};`),
        ...PULL_JOB_EXTRA_COLS.map(([col, def]) => `ALTER TABLE pull_jobs ADD COLUMN IF NOT EXISTS "${col}" ${def};`)
      ];
      await client.query(alterStmts.join('\n'));
    } finally {
      await client.query('SELECT pg_advisory_unlock(73829104)').catch(() => {});
      client.release();
    }
  }

  return {
    isPg: true,
    async get(sql, ...params) {
      const res = await pool.query(translateSqlForPg(sql), normalizeParams(params));
      return res.rows[0] ?? undefined;
    },
    async all(sql, ...params) {
      const res = await pool.query(translateSqlForPg(sql), normalizeParams(params));
      return res.rows;
    },
    async run(sql, ...params) {
      let pgSql = translateSqlForPg(sql);
      const insMatch = pgSql.match(/^\s*INSERT\s+INTO\s+["']?([a-zA-Z0-9_]+)["']?/i);
      const returnsId = insMatch && SERIAL_INSERT_TABLES.has(insMatch[1]) && !/\bRETURNING\b/i.test(pgSql);
      if (returnsId) {
        pgSql = `${pgSql.replace(/;\s*$/, '')} RETURNING id`;
      }
      const res = await pool.query(pgSql, normalizeParams(params));
      return {
        changes: res.rowCount ?? 0,
        lastInsertRowid: returnsId && res.rows[0]?.id !== undefined ? Number(res.rows[0].id) : null
      };
    },
    async exec(sql) {
      await pool.query(sql);
    },
    async close() {
      await pool.end();
      instance = null;
      initPromise = null;
    }
  };
}

export async function getDb() {
  if (instance) return instance;
  if (!initPromise) {
    initPromise = (async () => {
      const pgUrl = getDatabaseUrl();
      instance = pgUrl ? await createPostgresAdapter(pgUrl) : await createSqliteAdapter();
      return instance;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export const initDb = getDb;

export async function cleanExpiredSessions() {
  const db = await getDb();
  await db.run('DELETE FROM sessions WHERE expires_at < ?', Date.now());
}

export async function addAuditLog(owner, eventType, summary, { serverId = null, guildid = null, countValue = 1, meta = null } = {}) {
  try {
    const db = await getDb();
    await db.run(
      'INSERT INTO audit_logs (owner, server_id, guildid, event_type, summary, count_value, meta_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
      owner,
      serverId,
      guildid ? String(guildid) : null,
      eventType,
      summary,
      countValue,
      meta ? JSON.stringify(meta) : null
    );
  } catch {
    // Non-fatal audit log failure
  }
}
