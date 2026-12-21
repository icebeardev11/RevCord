import { addAuditLog } from './db.mjs';
import { logError, sendWebhook } from './security.mjs';

const DISCORD_API = 'https://discord.com/api/v10';

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function parseRetryAfterMs(response) {
  const raw = response.headers.get('retry-after');
  const sec = Number.parseFloat(raw || '');
  if (Number.isFinite(sec) && sec > 0) {
    return Math.min(Math.max(Math.ceil(sec * 1000) + 150, 250), 60000);
  }
  return 2000;
}

export async function resolveServerBotConfig(db, cfg, serverRow) {
  if (serverRow?.bot_id) {
    const bot = await db.get('SELECT * FROM bots WHERE id = ?', serverRow.bot_id);
    if (bot && bot.bot_token) {
      return {
        source: 'db',
        botId: bot.id,
        name: bot.name,
        clientId: bot.client_id,
        clientSecret: bot.client_secret,
        botToken: bot.bot_token,
        status: bot.status,
        lastError: bot.last_error,
      };
    }
  }
  if (serverRow?.owner) {
    const firstValidBot = await db.get(
      "SELECT * FROM bots WHERE owner = ? AND status = 'valid' ORDER BY id ASC LIMIT 1",
      serverRow.owner
    );
    if (firstValidBot && firstValidBot.bot_token) {
      return {
        source: 'db',
        botId: firstValidBot.id,
        name: firstValidBot.name,
        clientId: firstValidBot.client_id,
        clientSecret: firstValidBot.client_secret,
        botToken: firstValidBot.bot_token,
        status: firstValidBot.status,
        lastError: firstValidBot.last_error,
      };
    }
  }
  return {
    source: 'env',
    botId: null,
    name: `${cfg.appName} Default (.env)`,
    clientId: cfg.clientId,
    clientSecret: cfg.clientSecret,
    botToken: cfg.botToken,
    status: cfg.botToken ? 'unknown' : 'missing',
    lastError: cfg.botToken ? null : 'DISCORD_BOT_TOKEN not configured in .env or Bots page.',
  };
}

export async function validateBotCredentials(botToken, clientId = '') {
  if (!botToken) {
    return { valid: false, status: 'missing', error: 'Bot token is empty.' };
  }
  try {
    const res = await fetch(`${DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bot ${botToken}` },
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.id) {
      return {
        valid: false,
        status: 'invalid',
        httpStatus: res.status,
        error: body?.message || `Discord API rejected token (HTTP ${res.status}). Bot token may be invalid or banned.`,
      };
    }

    let resolvedAppId = String(body.id);
    let appName = body.username;
    try {
      const appRes = await fetch(`${DISCORD_API}/oauth2/applications/@me`, {
        headers: { Authorization: `Bot ${botToken}` },
        signal: AbortSignal.timeout(8000),
      });
      if (appRes.ok) {
        const appData = await appRes.json().catch(() => null);
        if (appData?.id) resolvedAppId = String(appData.id);
        if (appData?.name) appName = appData.name;
      }
    } catch {
      // Fallback to botUser.id
    }

    if (clientId && resolvedAppId !== String(clientId).trim()) {
      return {
        valid: false,
        status: 'mismatch',
        clientId: resolvedAppId,
        botUser: body,
        error: `Bot token belongs to application ID ${resolvedAppId}, which does not match Client ID ${clientId}.`,
      };
    }
    const avatarUrl = body.avatar
      ? `https://cdn.discordapp.com/avatars/${body.id}/${body.avatar}.png?size=128`
      : null;
    return {
      valid: true,
      status: 'valid',
      clientId: resolvedAppId,
      appName,
      botUser: body,
      username: body.discriminator && body.discriminator !== '0' ? `${body.username}#${body.discriminator}` : body.username,
      avatarUrl,
      error: null,
    };
  } catch (err) {
    return {
      valid: false,
      status: 'error',
      error: `Network error reaching Discord API: ${err?.message || err}`,
    };
  }
}

export async function fetchBotGuilds(botToken) {
  if (!botToken) return { ok: false, guilds: [], error: 'Bot token is missing.' };
  try {
    const res = await fetch(`${DISCORD_API}/users/@me/guilds?limit=200`, {
      headers: { Authorization: `Bot ${botToken}` },
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(body)) {
      return { ok: false, guilds: [], error: body?.message || `Discord API error HTTP ${res.status}` };
    }
    return {
      ok: true,
      guilds: body.map((g) => ({
        id: String(g.id),
        name: g.name,
        owner: Boolean(g.owner),
        iconUrl: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=128` : null,
      })),
      error: null,
    };
  } catch (err) {
    return { ok: false, guilds: [], error: err?.message || 'Network error fetching guilds' };
  }
}

export async function leaveBotGuild(botToken, guildId) {
  if (!botToken || !guildId) return { ok: false, error: 'Missing bot token or guild ID.' };
  try {
    const res = await fetch(`${DISCORD_API}/users/@me/guilds/${guildId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bot ${botToken}` },
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 204 || res.ok) return { ok: true };
    const body = await res.json().catch(() => null);
    return { ok: false, error: body?.message || `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error leaving guild' };
  }
}

export async function fetchGuildRoles(botToken, guildId) {
  if (!botToken || !guildId) return { ok: false, roles: [], error: 'Missing bot token or guild ID.' };
  try {
    const res = await fetch(`${DISCORD_API}/guilds/${guildId}/roles`, {
      headers: { Authorization: `Bot ${botToken}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(body)) {
      return { ok: false, roles: [], error: body?.message || `HTTP ${res.status}` };
    }
    const roles = body
      .filter((r) => r.name !== '@everyone' && !r.managed)
      .sort((a, b) => b.position - a.position)
      .map((r) => ({ id: String(r.id), name: r.name, color: r.color }));
    return { ok: true, roles, error: null };
  } catch (err) {
    return { ok: false, roles: [], error: err?.message || 'Network error fetching roles' };
  }
}

export async function checkBotInGuild(botToken, guildId) {
  if (!botToken || !guildId) {
    return { inGuild: false, error: 'Missing bot token or guild ID.', roles: [] };
  }
  try {
    const res = await fetch(`${DISCORD_API}/guilds/${guildId}`, {
      headers: { Authorization: `Bot ${botToken}` },
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.id) {
      return {
        inGuild: false,
        httpStatus: res.status,
        error: body?.message || `Bot cannot access guild ${guildId} (HTTP ${res.status}). Invite the bot to this server first.`,
        roles: [],
      };
    }
    const iconUrl = body.icon
      ? `https://cdn.discordapp.com/icons/${body.id}/${body.icon}.png?size=128`
      : null;
    const roles = Array.isArray(body.roles)
      ? body.roles
          .filter((r) => r.name !== '@everyone' && !r.managed)
          .sort((a, b) => b.position - a.position)
          .map((r) => ({ id: r.id, name: r.name, color: r.color }))
      : [];
    return {
      inGuild: true,
      guildName: body.name,
      iconUrl,
      roles,
      error: null,
    };
  } catch (err) {
    return { inGuild: false, error: err?.message || 'Network error', roles: [] };
  }
}

export async function isMemberInGuild(botToken, guildId, userId) {
  try {
    const res = await fetch(`${DISCORD_API}/guilds/${guildId}/members/${userId}`, {
      headers: { Authorization: `Bot ${botToken}` },
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchGuildChannels(botToken, guildId) {
  if (!botToken || !guildId || !/^\d{17,20}$/.test(String(guildId))) {
    return { ok: false, channels: [], error: 'Missing bot token or valid Guild ID.' };
  }
  try {
    const res = await fetch(`${DISCORD_API}/guilds/${guildId}/channels`, {
      headers: { Authorization: `Bot ${botToken}` },
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(body)) {
      return { ok: false, channels: [], error: body?.message || `Discord HTTP ${res.status}` };
    }
    const channels = body
      .filter((c) => c.type === 0 || c.type === 5)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((c) => ({ id: c.id, name: c.name, type: c.type }));
    return { ok: true, channels, error: null };
  } catch (err) {
    return { ok: false, channels: [], error: err?.message || 'Network error' };
  }
}

export async function sendChannelMessage(botToken, channelId, payload) {
  if (!botToken || !channelId || !/^\d{17,20}$/.test(String(channelId))) {
    return { ok: false, error: 'Invalid bot token or Discord channel ID.' };
  }
  try {
    const res = await fetch(`${DISCORD_API}/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${botToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      let detail = body?.message || `Discord HTTP ${res.status}`;
      if (res.status === 403) {
        detail += ' — Give the bot "View Channel", "Send Messages", and "Embed Links" permissions in that channel.';
      } else if (body?.errors && typeof body.errors === 'object') {
        detail += ` (${JSON.stringify(body.errors).slice(0, 180)})`;
      }
      return { ok: false, error: detail };
    }
    return { ok: true, messageId: body?.id || null };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error' };
  }
}

export async function fetchBotProfile(botToken) {
  if (!botToken) return null;
  try {
    const res = await fetch(`${DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bot ${botToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const u = await res.json().catch(() => null);
    if (!u?.id) return null;
    const avatarUrl = u.avatar
      ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=256`
      : null;
    return {
      id: u.id,
      username: u.username || 'RevCord',
      avatarUrl,
    };
  } catch {
    return null;
  }
}

export async function sendWebhookMessage(webhookUrl, payload) {
  if (!webhookUrl) return { ok: false, error: 'Missing webhook URL.' };
  try {
    const sep = webhookUrl.includes('?') ? '&' : '?';
    const targetUrl = `${webhookUrl}${sep}with_components=true`;
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    });
    if (res.status === 204 || res.ok) {
      const body = res.status === 204 ? null : await res.json().catch(() => null);
      return { ok: true, messageId: body?.id || null };
    }
    const body = await res.json().catch(() => null);
    let detail = body?.message || `Discord Webhook HTTP ${res.status}`;
    if (body?.errors && typeof body.errors === 'object') {
      detail += ` (${JSON.stringify(body.errors).slice(0, 180)})`;
    }
    return { ok: false, error: detail };
  } catch (err) {
    return { ok: false, error: err?.message || 'Webhook network error' };
  }
}

export async function createChannelWebhook(botToken, channelId, name = 'RevCord Logs') {
  if (!botToken || !channelId || !/^\d{17,20}$/.test(String(channelId))) {
    return { ok: false, error: 'Invalid bot token or Discord channel ID.' };
  }
  try {
    const res = await fetch(`${DISCORD_API}/channels/${channelId}/webhooks`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${botToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: String(name || 'RevCord Logs').slice(0, 80) }),
      signal: AbortSignal.timeout(12000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.url) {
      return { ok: false, error: body?.message || `Discord HTTP ${res.status} (Ensure bot has Manage Webhooks)` };
    }
    return { ok: true, url: body.url };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error' };
  }
}

export async function addUserToGuild(cfg, botToken, member, serverOrTarget) {
  const guildId = serverOrTarget.guildid;
  const isRemoveMode = serverOrTarget.verify_action === 'remove';
  const targetRoleIds = Array.isArray(serverOrTarget.roleIds)
    ? serverOrTarget.roleIds.filter((r) => /^\d{17,20}$/.test(String(r))).map(String)
    : serverOrTarget.roleid && /^\d{17,20}$/.test(String(serverOrTarget.roleid))
      ? [String(serverOrTarget.roleid)]
      : [];
  const assignRoleIds = isRemoveMode ? [] : targetRoleIds;

  for (let attempt = 0; attempt < 3; attempt++) {
    const body = assignRoleIds.length > 0
      ? { access_token: member.access_token, roles: assignRoleIds }
      : { access_token: member.access_token };

    const res = await fetch(`${DISCORD_API}/guilds/${guildId}/members/${member.userid}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bot ${botToken}`,
        'Content-Type': 'application/json',
        'X-RateLimit-Precision': 'millisecond',
        'User-Agent': `${cfg.appName}/2.0`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });

    if (res.status === 204 || res.status === 201 || res.status === 200) {
      if (isRemoveMode && targetRoleIds.length > 0) {
        for (const rid of targetRoleIds) {
          await fetch(`${DISCORD_API}/guilds/${guildId}/members/${member.userid}/roles/${rid}`, {
            method: 'DELETE',
            headers: { Authorization: `Bot ${botToken}` },
            signal: AbortSignal.timeout(10000),
          }).catch(() => {});
        }
      } else if (res.status === 204 && assignRoleIds.length > 0) {
        for (const rid of assignRoleIds) {
          await fetch(`${DISCORD_API}/guilds/${guildId}/members/${member.userid}/roles/${rid}`, {
            method: 'PUT',
            headers: { Authorization: `Bot ${botToken}`, 'Content-Type': 'application/json' },
            body: '{}',
            signal: AbortSignal.timeout(10000),
          }).catch(() => {});
        }
      }
      return { ok: true, status: res.status };
    }
    if (res.status === 429) {
      await sleep(parseRetryAfterMs(res));
      continue;
    }
    const errBody = await res.json().catch(() => null);
    const errCode = errBody?.code ? `[${errBody.code}] ` : '';
    const errMsg = `${errCode}${errBody?.message || `HTTP ${res.status}`}`;

    // If Discord rejected because of role hierarchy or permissions while adding/updating roles,
    // retry without `roles` or check if the user is already inside the guild so verification still succeeds.
    if ((res.status === 403 || res.status === 400) && assignRoleIds.length > 0) {
      const retryRes = await fetch(`${DISCORD_API}/guilds/${guildId}/members/${member.userid}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bot ${botToken}`,
          'Content-Type': 'application/json',
          'X-RateLimit-Precision': 'millisecond',
          'User-Agent': `${cfg.appName}/2.0`,
        },
        body: JSON.stringify({ access_token: member.access_token }),
        signal: AbortSignal.timeout(15000),
      }).catch(() => null);

      if (retryRes && (retryRes.status === 204 || retryRes.status === 201 || retryRes.status === 200)) {
        for (const rid of assignRoleIds) {
          await fetch(`${DISCORD_API}/guilds/${guildId}/members/${member.userid}/roles/${rid}`, {
            method: 'PUT',
            headers: { Authorization: `Bot ${botToken}`, 'Content-Type': 'application/json' },
            body: '{}',
            signal: AbortSignal.timeout(10000),
          }).catch(() => {});
        }
        return { ok: true, status: retryRes.status, warning: `Joined, but role assignment returned: ${errMsg}` };
      }
    }

    // Check if the user is ALREADY in the guild (e.g. Discord returned 403 on PUT due to OAuth/role quirk)
    if (res.status === 403 || res.status === 400) {
      const checkRes = await fetch(`${DISCORD_API}/guilds/${guildId}/members/${member.userid}`, {
        headers: { Authorization: `Bot ${botToken}` },
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);
      if (checkRes && checkRes.ok) {
        for (const rid of assignRoleIds) {
          await fetch(`${DISCORD_API}/guilds/${guildId}/members/${member.userid}/roles/${rid}`, {
            method: 'PUT',
            headers: { Authorization: `Bot ${botToken}`, 'Content-Type': 'application/json' },
            body: '{}',
            signal: AbortSignal.timeout(10000),
          }).catch(() => {});
        }
        return { ok: true, status: 200, alreadyInGuild: true };
      }
    }

    return { ok: false, status: res.status, error: errMsg };
  }
  return { ok: false, status: 429, error: 'Rate limited' };
}

export async function refreshUserToken(cfg, db, botCfg, member) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const params = new URLSearchParams({
      client_id: botCfg.clientId,
      client_secret: botCfg.clientSecret,
      grant_type: 'refresh_token',
      refresh_token: member.refresh_token,
      redirect_uri: cfg.redirectUri,
    });

    const res = await fetch(`${DISCORD_API}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      signal: AbortSignal.timeout(15000),
    });

    if (res.status === 429) {
      await sleep(parseRetryAfterMs(res));
      continue;
    }
    if (!res.ok) return { ok: false, status: res.status };

    const data = await res.json().catch(() => null);
    if (!data?.access_token || !data?.refresh_token) return { ok: false, status: 400 };

    await db.run(
      'UPDATE members SET access_token = ?, refresh_token = ?, authorized = 1 WHERE id = ?',
      data.access_token,
      data.refresh_token,
      member.id
    );
    member.access_token = data.access_token;
    member.refresh_token = data.refresh_token;
    return { ok: true, status: 200 };
  }
  return { ok: false, status: 429 };
}

export async function pullServerMembers(cfg, db, serverRow, options = {}) {
  const opts = typeof options === 'string' ? { targetUserId: options } : (options || {});
  const targetUserId = opts.targetUserId || null;
  const targetGuildId = opts.targetGuildId && /^\d{17,20}$/.test(String(opts.targetGuildId))
    ? String(opts.targetGuildId)
    : String(serverRow?.guildid || '');
  const roleIds = Array.isArray(opts.roleIds)
    ? opts.roleIds
    : (targetGuildId === String(serverRow?.guildid || '') && serverRow?.roleid ? [String(serverRow.roleid)] : []);
  const limit = opts.limit && Number(opts.limit) > 0 ? Math.floor(Number(opts.limit)) : null;
  const delayMs = opts.delaySeconds !== undefined && Number(opts.delaySeconds) > 0
    ? Math.min(Math.floor(Number(opts.delaySeconds) * 1000), 60000)
    : 75;
  const preventDuplicates = Boolean(opts.preventDuplicates);
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  const shouldAbort = typeof opts.shouldAbort === 'function' ? opts.shouldAbort : null;

  if (!serverRow?.guildid || !targetGuildId) {
    return { ok: false, error: 'Source or destination Discord Guild ID is missing.', restored: 0, total: 0, skipped: 0, deauthorized: 0 };
  }
  const botCfg = await resolveServerBotConfig(db, cfg, serverRow);
  if (!botCfg.botToken || !botCfg.clientId || !botCfg.clientSecret) {
    return {
      ok: false,
      error: 'Missing Discord Bot Token, Client ID, or Client Secret. Configure them in Bots or .env.',
      restored: 0,
      total: 0,
      skipped: 0,
      deauthorized: 0,
    };
  }

  let members = targetUserId
    ? await db.all(
        "SELECT * FROM members WHERE server = ? AND userid = ? AND authorized = 1 AND access_token IS NOT NULL AND access_token != '' AND refresh_token IS NOT NULL AND refresh_token != ''",
        String(serverRow.guildid),
        String(targetUserId)
      )
    : await db.all(
        "SELECT * FROM members WHERE server = ? AND authorized = 1 AND access_token IS NOT NULL AND access_token != '' AND refresh_token IS NOT NULL AND refresh_token != '' ORDER BY id ASC",
        String(serverRow.guildid)
      );

  if (limit && members.length > limit) {
    members = members.slice(0, limit);
  }

  if (members.length === 0) {
    return { ok: false, error: 'No pullable verified members found for this server.', restored: 0, total: 0, skipped: 0, deauthorized: 0 };
  }

  let restored = 0;
  let skipped = 0;
  let deauthorized = 0;
  let failed = 0;
  let maxGuilds = 0;
  let processed = 0;
  let lastError = null;
  const logs = [];
  const pushLog = (t, member, msg) => {
    logs.push({
      t,
      u: String(member?.discord_username || 'Member').slice(0, 32),
      id: String(member?.userid || ''),
      msg: String(msg || '').slice(0, 90),
    });
    if (logs.length > 100) logs.shift();
  };
  const emitProgress = async (done = false) => {
    if (onProgress) {
      await onProgress({ processed, restored, skipped, deauthorized, failed, maxGuilds, logs, total: members.length, done });
    }
  };
  const targetObj = { guildid: targetGuildId, roleIds };

  try {
    for (const member of members) {
      if (shouldAbort && (await shouldAbort())) break;

      if (preventDuplicates) {
        const exists = await isMemberInGuild(botCfg.botToken, targetGuildId, member.userid);
        if (exists) {
          skipped++;
          processed++;
          pushLog('skip', member, 'Already in server');
          await emitProgress(false);
          continue;
        }
      }

      let joinRes = await addUserToGuild(cfg, botCfg.botToken, member, targetObj);
      if (!joinRes.ok) {
        const errStr = String(joinRes.error || '');
        // Discord error 30001: user has hit the maximum 100 servers limit
        if (errStr.includes('[30001]') || /maximum number of guilds|100 servers/i.test(errStr)) {
          maxGuilds++;
          failed++;
          processed++;
          lastError = errStr;
          pushLog('max', member, 'Max 100 servers reached');
          await emitProgress(false);
          continue;
        }
        const refRes = await refreshUserToken(cfg, db, botCfg, member);
        if (refRes.status === 400 || refRes.status === 401) {
          await db.run('UPDATE members SET authorized = 0 WHERE id = ?', member.id);
          if (serverRow?.kick_deauthorized) {
            await fetch(`${DISCORD_API}/guilds/${serverRow.guildid}/members/${member.userid}`, {
              method: 'DELETE',
              headers: { Authorization: `Bot ${botCfg.botToken}` },
              signal: AbortSignal.timeout(8000),
            }).catch(() => {});
          } else if (serverRow?.remove_unauth_role && serverRow?.roleid) {
            await fetch(`${DISCORD_API}/guilds/${serverRow.guildid}/members/${member.userid}/roles/${serverRow.roleid}`, {
              method: 'DELETE',
              headers: { Authorization: `Bot ${botCfg.botToken}` },
              signal: AbortSignal.timeout(8000),
            }).catch(() => {});
          }
          deauthorized++;
          processed++;
          pushLog('deauth', member, 'Token revoked / Deauthorized');
          await emitProgress(false);
          continue;
        }
        if (!refRes.ok) {
          failed++;
          lastError = `Token refresh HTTP ${refRes.status}`;
          processed++;
          pushLog('fail', member, lastError);
          await emitProgress(false);
          continue;
        }
        joinRes = await addUserToGuild(cfg, botCfg.botToken, member, targetObj);
        if (!joinRes.ok) {
          const retryErr = String(joinRes.error || '');
          if (retryErr.includes('[30001]') || /maximum number of guilds|100 servers/i.test(retryErr)) {
            maxGuilds++;
            pushLog('max', member, 'Max 100 servers reached');
          } else {
            pushLog('fail', member, retryErr || 'Failed to add');
          }
          failed++;
          lastError = retryErr;
          processed++;
          await emitProgress(false);
          continue;
        }
      }
      restored++;
      processed++;
      pushLog('added', member, joinRes.alreadyInGuild ? 'Already in guild (verified)' : 'Added to server');
      await emitProgress(false);
      await sleep(delayMs);
    }

    await addAuditLog(
      serverRow.owner,
      'pull',
      `Pulled ${restored}/${members.length} members from ${serverRow.name} into guild ${targetGuildId} (${skipped} skipped, ${maxGuilds} max-100, ${deauthorized} deauth, ${failed} failed)`,
      { serverId: serverRow.id, guildid: targetGuildId, countValue: restored }
    );

    if (serverRow.webhook) {
      const em = cfg.emojis || {};
      const srvEmoji = serverRow.custom_emoji || em.shield || '🛡️';
      await sendWebhook(serverRow.webhook, '', `${cfg.appName} Pull Logs`, [{
        title: `${em.bolt || '⚡'} Cross-Server Member Pull Completed`,
        color: 0x06b6d4,
        timestamp: new Date().toISOString(),
        fields: [
          { name: `${srvEmoji} Source Server`, value: `${serverRow.name} (\`${serverRow.guildid}\`)`, inline: true },
          { name: `${em.globe || '🌐'} Destination Guild`, value: `\`${targetGuildId}\``, inline: true },
          { name: `${em.users || '👥'} Restored`, value: `**${restored}** / ${members.length}`, inline: true },
          { name: `${em.sparkle || '✨'} Skipped`, value: `${skipped}`, inline: true },
          { name: 'Max 100 Servers', value: `${maxGuilds}`, inline: true },
          { name: `${em.lock || '🔒'} Deauthorized`, value: `${deauthorized}`, inline: true },
        ],
      }]);
    }

    await emitProgress(true);
    return { ok: true, restored, total: members.length, skipped, deauthorized, failed, maxGuilds, logs, lastError };
  } catch (err) {
    await logError('PullMembers', 'discord-api.pullServerMembers', err?.message || String(err));
    return { ok: false, error: err?.message || 'Unexpected pull failure', restored, total: members.length, skipped, deauthorized, failed, maxGuilds, logs };
  }
}

export async function checkServerDeauthLive(cfg, db, serverRow, maxCheck = 200) {
  if (!serverRow?.guildid) {
    return { ok: false, error: 'Server Guild ID is missing.' };
  }
  const botCfg = await resolveServerBotConfig(db, cfg, serverRow);
  if (!botCfg?.clientId || !botCfg?.clientSecret) {
    return { ok: false, error: 'Missing Discord Client ID or Client Secret.' };
  }

  const members = await db.all(
    "SELECT id, userid, discord_username, access_token, refresh_token FROM members WHERE server = ? AND authorized = 1 ORDER BY id ASC LIMIT ?",
    String(serverRow.guildid),
    Math.max(1, Math.min(200, Number(maxCheck || 200)))
  );

  if (members.length === 0) {
    return { ok: true, checked: 0, valid: 0, newlyDeauth: 0, revokedUsers: [] };
  }

  let valid = 0;
  let newlyDeauth = 0;
  const revokedUsers = [];

  // Controlled parallel batches of 5 to keep it fast & rate-limit friendly
  for (let i = 0; i < members.length; i += 5) {
    const batch = members.slice(i, i + 5);
    await Promise.all(
      batch.map(async (m) => {
        if (!m.access_token && !m.refresh_token) {
          await db.run('UPDATE members SET authorized = 0 WHERE id = ?', m.id);
          newlyDeauth++;
          revokedUsers.push(m.discord_username || m.userid);
          return;
        }
        try {
          let isValid = false;
          if (m.access_token) {
            const meRes = await fetch(`${DISCORD_API}/users/@me`, {
              headers: { Authorization: `Bearer ${m.access_token}` },
              signal: AbortSignal.timeout(7000),
            });
            if (meRes.ok) {
              isValid = true;
            } else if (meRes.status === 401 && m.refresh_token) {
              const ref = await refreshUserToken(cfg, db, botCfg, m);
              if (ref.ok) {
                isValid = true;
              } else if (ref.status === 400 || ref.status === 401) {
                await db.run('UPDATE members SET authorized = 0 WHERE id = ?', m.id);
                newlyDeauth++;
                revokedUsers.push(m.discord_username || m.userid);
                return;
              }
            }
          } else if (m.refresh_token) {
            const ref = await refreshUserToken(cfg, db, botCfg, m);
            if (ref.ok) isValid = true;
            else if (ref.status === 400 || ref.status === 401) {
              await db.run('UPDATE members SET authorized = 0 WHERE id = ?', m.id);
              newlyDeauth++;
              revokedUsers.push(m.discord_username || m.userid);
              return;
            }
          }
          if (isValid) valid++;
        } catch {
          // Transient network error: do not falsely mark deauthorized
        }
      })
    );
  }

  return {
    ok: true,
    checked: members.length,
    valid,
    newlyDeauth,
    revokedUsers: revokedUsers.slice(0, 20),
  };
}

export async function lookupIpCountry(ip) {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip === '0.0.0.0' || ip.startsWith('192.168.') || ip.startsWith('10.')) {
    return 'Local';
  }
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=country`, {
      signal: AbortSignal.timeout(3000),
    });
    const data = await res.json().catch(() => null);
    if (data?.country) return String(data.country).slice(0, 64);
  } catch {
    // Ignore geo lookup failure
  }
  return 'Unknown';
}
