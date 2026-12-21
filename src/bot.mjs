import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client, GatewayIntentBits, PermissionFlagsBits, SlashCommandBuilder, EmbedBuilder, ActivityType, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { getConfig } from './env.mjs';
import { getDb } from './db.mjs';
import { logError } from './security.mjs';
import { pullServerMembers, resolveServerBotConfig } from './discord-api.mjs';

const activeClients = new Map(); // token -> { client, startedAt, guilds }
const activePulls = new Set();
let syncTimer = null;
let syncInFlight = false;

export function getBotGatewayStats() {
  const bots = [];
  let totalGuilds = 0;
  for (const [, entry] of activeClients.entries()) {
    const c = entry.client;
    const guildCount = c?.guilds?.cache?.size || 0;
    totalGuilds += guildCount;
    bots.push({
      tag: c?.user?.tag || 'connecting',
      id: c?.user?.id || null,
      guilds: guildCount,
      pingMs: Number.isFinite(c?.ws?.ping) ? Math.round(c.ws.ping) : null,
      uptimeMs: Date.now() - entry.startedAt,
    });
  }
  return {
    onlineBots: bots.length,
    totalGuilds,
    activePulls: activePulls.size,
    bots,
  };
}

function makeEmbed(cfg, user, title, description, color = 0x06b6d4) {
  return new EmbedBuilder()
    .setTitle(title)
    .setDescription(description)
    .setColor(color)
    .setAuthor({ name: `${cfg.emojis?.shield || '🛡️'} ${cfg.appName}`, url: cfg.appUrl })
    .setFooter({ text: `Requested by ${user.username} • ID ${user.id}`, iconURL: user.displayAvatarURL() })
    .setTimestamp();
}

async function handlePull(interaction) {
  const cfg = getConfig();
  const em = cfg.emojis || {};
  const guild = interaction.guild;
  if (!guild) {
    await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, `${em.warn || '🚨'} Server Error`, 'Run this command inside a Discord server.', 0xef4444)], ephemeral: true });
    return;
  }

  const isAuthorized =
    guild.ownerId === interaction.user.id ||
    interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
    (cfg.ownerDiscordId && cfg.ownerDiscordId === interaction.user.id);

  if (!isAuthorized) {
    await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, `${em.lock || '🔒'} Permission Denied`, 'Only the server owner or an Administrator can run `/pull`.', 0xef4444)], ephemeral: true });
    return;
  }

  const db = await getDb();
  const server = await db.get('SELECT * FROM servers WHERE guildid = ? AND deleted_at IS NULL', guild.id);
  if (!server) {
    await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, `${em.warn || '🚨'} Server Not Registered`, `Guild ID \`${guild.id}\` is not linked in ${cfg.appName}.`, 0xef4444)], ephemeral: true });
    return;
  }

  const bannedRow = await db.get('SELECT reason FROM banned WHERE server = ?', guild.id);
  if (server.banned || bannedRow) {
    await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, `${em.warn || '🚨'} Server Suspended`, `Reason: ${server.banned || bannedRow.reason}`, 0xef4444)], ephemeral: true });
    return;
  }

  if (activePulls.has(guild.id)) {
    await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, `${em.bolt || '⚡'} Pull In Progress`, 'A member restore job is already running for this server.', 0x4f46e5)], ephemeral: true });
    return;
  }

  const srvEmoji = server.custom_emoji || em.shield || '🛡️';
  activePulls.add(guild.id);
  try {
    await interaction.reply({
      embeds: [makeEmbed(cfg, interaction.user, `${em.bolt || '⚡'} Member Pull Started`, `${srvEmoji} Restoring verified members into **${server.name}**...`, 0x06b6d4)],
    });
    const result = await pullServerMembers(cfg, db, server);
    if (!result.ok) {
      await interaction.followUp({ embeds: [makeEmbed(cfg, interaction.user, `${em.warn || '🚨'} Migration Error`, result.error || 'Pull failed.', 0xef4444)] });
    } else {
      const lines = [
        `${em.check || '✅'} Restored **${result.restored}** / **${result.total}** pullable members.`,
      ];
      if (result.skipped > 0) lines.push(`${em.sparkle || '✨'} Skipped **${result.skipped}** duplicate member(s).`);
      if (result.deauthorized > 0) lines.push(`${em.lock || '🔒'} Marked **${result.deauthorized}** revoked token(s) as deauthorized.`);
      await interaction.followUp({ embeds: [makeEmbed(cfg, interaction.user, `${srvEmoji} Migration Complete`, lines.join('\n'), 0x10f5a8)] });
    }
  } finally {
    activePulls.delete(guild.id);
  }
}

async function handleStatus(interaction) {
  const cfg = getConfig();
  const em = cfg.emojis || {};
  const guild = interaction.guild;
  if (!guild) {
    await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, `${em.warn || '🚨'} Server Error`, 'Run this command inside a Discord server.', 0xef4444)], ephemeral: true });
    return;
  }

  const db = await getDb();
  const server = await db.get('SELECT * FROM servers WHERE guildid = ? AND deleted_at IS NULL', guild.id);
  if (!server) {
    await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, `${em.warn || '🚨'} Not Linked`, `Guild ID \`${guild.id}\` is not linked in your ${cfg.appName} dashboard.`, 0xef4444)], ephemeral: true });
    return;
  }

  const pullable = (await db.get('SELECT COUNT(*) AS cnt FROM members WHERE server = ? AND authorized = 1', guild.id)).cnt;
  const deauth = (await db.get('SELECT COUNT(*) AS cnt FROM members WHERE server = ? AND authorized = 0', guild.id)).cnt;
  const verifyLink = `${cfg.appUrl}/v/${encodeURIComponent(server.name)}`;
  const botCfg = await resolveServerBotConfig(db, cfg, server);
  const srvEmoji = server.custom_emoji || em.shield || '🛡️';

  const desc = [
    `${srvEmoji} **Server:** \`${server.name}\``,
    `${em.bot || '🤖'} **Connected Bot:** ${botCfg.name}`,
    `${em.users || '👥'} **Pullable Members:** \`${pullable}\` (${em.lock || '🔒'} Deauthorized: \`${deauth}\`)`,
    `${em.check || '✅'} **Verified Role:** ${server.roleid ? `<@&${server.roleid}>` : 'None'}`,
    `${em.shield || '🛡️'} **Anti-VPN:** ${server.vpncheck ? 'Enabled' : 'Disabled'}`,
    `${em.globe || '🌐'} **Verify Portal:** ${verifyLink}`,
  ].join('\n');

  await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, `${srvEmoji} ${cfg.appName} Server Status`, desc, 0x10f5a8)], ephemeral: true });
}

async function handleVerifyEmbed(interaction) {
  const cfg = getConfig();
  const guild = interaction.guild;
  if (!guild) {
    await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, 'Server Error', 'Run this command inside a Discord server.', 0xef4444)], ephemeral: true });
    return;
  }
  const isAuthorized =
    guild.ownerId === interaction.user.id ||
    interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
    (cfg.ownerDiscordId && cfg.ownerDiscordId === interaction.user.id);
  if (!isAuthorized) {
    await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, 'Permission Denied', 'Only an Administrator can post verification embeds.', 0xef4444)], ephemeral: true });
    return;
  }
  const db = await getDb();
  const server = await db.get('SELECT * FROM servers WHERE guildid = ? AND deleted_at IS NULL', guild.id);
  if (!server) {
    await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, 'Not Linked', `Guild ID \`${guild.id}\` is not registered in ${cfg.appName}.`, 0xef4444)], ephemeral: true });
    return;
  }

  const verifyUrl = `${cfg.appUrl}/v/${encodeURIComponent(server.name)}`;
  const colorInt = Number.parseInt(String(server.verify_panel_color || '#86efac').replace('#', ''), 16) || 0x86efac;
  const emoji = server.custom_emoji && !String(server.custom_emoji).startsWith('<') ? `${server.custom_emoji} ` : '';
  const title = server.verify_panel_title || `Verify in ${server.display_name || server.name}`;
  const desc = server.verify_panel_desc || 'Click the button below to verify your Discord account and receive your server role.';
  const thumbUrl = server.pic && /^https?:\/\//i.test(String(server.pic))
    ? server.pic
    : interaction.client.user?.displayAvatarURL({ extension: 'png', size: 256 }) || null;

  const headerBlock = thumbUrl
    ? {
        type: 9,
        components: [{ type: 10, content: `## ${emoji}${title}\n${desc}` }],
        accessory: { type: 11, media: { url: thumbUrl } },
      }
    : { type: 10, content: `## ${emoji}${title}\n${desc}` };

  const cv2Payload = {
    flags: 32768,
    components: [{
      type: 17,
      accent_color: colorInt,
      components: [
        headerBlock,
        { type: 14, divider: true, spacing: 1 },
        {
          type: 1,
          components: [{
            type: 2,
            style: 5,
            label: String(server.button_text || 'Verify with Discord').slice(0, 80),
            url: verifyUrl,
          }],
        },
        { type: 10, content: `-# Secured by ${cfg.appName} • Encrypted OAuth2 Verification` },
      ],
    }],
  };

  try {
    const res = await fetch(`https://discord.com/api/v10/channels/${interaction.channelId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${interaction.client.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(cv2Payload),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      await interaction.reply({ content: 'Verification CV2 panel sent to this channel.', ephemeral: true });
      return;
    }
  } catch {
    // Fallback to standard embed if CV2 fails
  }

  const embed = new EmbedBuilder()
    .setTitle(`${emoji}${title}`)
    .setDescription(desc)
    .setColor(colorInt)
    .setFooter({ text: `${cfg.appName} Verification` });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(server.button_text || 'Verify Now').setURL(verifyUrl)
  );
  await interaction.channel?.send({ embeds: [embed], components: [row] });
  await interaction.reply({ content: 'Verification panel sent to this channel.', ephemeral: true });
}

async function launchSingleClient(botToken) {
  if (!botToken || activeClients.has(botToken)) return activeClients.get(botToken)?.client || null;
  const cfg = getConfig();
  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
    failIfNotExists: false,
  });

  client.on('error', (err) => {
    logError('BotGateway', 'client.error', err?.message || String(err));
  });
  client.on('shardDisconnect', (event, shardId) => {
    console.warn(`[${cfg.appName} Bot] Shard ${shardId} disconnected (code ${event?.code}).`);
  });

  client.once('ready', async () => {
    console.log(`[${cfg.appName} Bot] Online as ${client.user.tag} (${client.guilds.cache.size} guilds)`);
    client.user.setPresence({
      status: 'online',
      activities: [{ name: `${cfg.emojis?.shield || '🛡️'} ${cfg.appName} Vault`, type: ActivityType.Watching }],
    });
    const commands = [
      new SlashCommandBuilder().setName('pull').setDescription(`Restore verified ${cfg.appName} members into this server.`).toJSON(),
      new SlashCommandBuilder().setName('status').setDescription(`Check ${cfg.appName} backup status for this server.`).toJSON(),
      new SlashCommandBuilder().setName('verify-embed').setDescription(`Post customizable ${cfg.appName} verification CV2 panel in this channel.`).toJSON(),
      new SlashCommandBuilder().setName('shutdown').setDescription(`Stop ${cfg.appName} bot gracefully (owner only).`).toJSON(),
    ];
    await client.application.commands.set(commands).catch((e) => console.error('[Bot] Command sync error:', e?.message));
  });

  client.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    try {
      if (interaction.commandName === 'pull') await handlePull(interaction);
      else if (interaction.commandName === 'status') await handleStatus(interaction);
      else if (interaction.commandName === 'verify-embed') await handleVerifyEmbed(interaction);
      else if (interaction.commandName === 'shutdown') {
        if (!cfg.ownerDiscordId || interaction.user.id !== cfg.ownerDiscordId) {
          await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, `${cfg.emojis?.lock || '🔒'} Permission Denied`, 'Only `OWNER_DISCORD_ID` can shut down the bot.', 0xef4444)], ephemeral: true });
          return;
        }
        await interaction.reply({ embeds: [makeEmbed(cfg, interaction.user, `${cfg.emojis?.bolt || '⚡'} Shutdown Started`, `Shutting down ${cfg.appName} bot...`, 0x06b6d4)], ephemeral: true });
        await client.destroy();
        activeClients.delete(botToken);
      }
    } catch (err) {
      logError('InteractionHandler', 'Bot.interactionCreate', err?.message || String(err));
    }
  });

  try {
    await client.login(botToken);
    activeClients.set(botToken, { client, startedAt: Date.now() });
    return client;
  } catch (err) {
    const msg = String(err?.message || err);
    console.error(`[${cfg.appName} Bot] Failed login for token ending ...${botToken.slice(-6)}:`, msg);
    if (/invalid token|disallowed intent|TokenInvalid/i.test(msg)) {
      const db = await getDb().catch(() => null);
      if (db) {
        await db.run("UPDATE bots SET status = 'invalid' WHERE bot_token = ?", botToken).catch(() => {});
      }
    }
    await client.destroy().catch(() => {});
    return null;
  }
}

export async function syncBotsGateway() {
  if (process.env.VERCEL || syncInFlight) return;
  syncInFlight = true;
  try {
    const cfg = getConfig();
    const db = await getDb();
    const desiredTokens = new Set();
    if (cfg.botToken) desiredTokens.add(cfg.botToken);

    const validBots = await db.all("SELECT bot_token FROM bots WHERE status = 'valid' AND bot_token != ''");
    for (const row of validBots) {
      desiredTokens.add(row.bot_token);
    }

    for (const [tok, entry] of activeClients.entries()) {
      if (!desiredTokens.has(tok)) {
        await entry.client.destroy().catch(() => {});
        activeClients.delete(tok);
      }
    }

    if (desiredTokens.size === 0) {
      console.log(`[${cfg.appName} Bot] No bot tokens configured yet (.env or Dashboard -> Bots) — bot gateway standby.`);
      return;
    }

    // Boot new bots in controlled parallel batches of 4 to avoid identify bursts
    const toBoot = Array.from(desiredTokens).filter((tok) => !activeClients.has(tok));
    for (let i = 0; i < toBoot.length; i += 4) {
      await Promise.allSettled(toBoot.slice(i, i + 4).map((tok) => launchSingleClient(tok)));
    }
  } finally {
    syncInFlight = false;
  }
}

export async function startBot() {
  await syncBotsGateway();
  if (!process.env.VERCEL && !syncTimer) {
    syncTimer = setInterval(() => {
      syncBotsGateway().catch(() => {});
    }, 5 * 60 * 1000);
    if (syncTimer.unref) syncTimer.unref();
  }
  return {
    async destroy() {
      if (syncTimer) {
        clearInterval(syncTimer);
        syncTimer = null;
      }
      for (const [, entry] of activeClients.entries()) {
        await entry.client.destroy().catch(() => {});
      }
      activeClients.clear();
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  getDb()
    .then(() => startBot())
    .catch((err) => {
      console.error('Bot startup failed:', err);
      process.exit(1);
    });
}
