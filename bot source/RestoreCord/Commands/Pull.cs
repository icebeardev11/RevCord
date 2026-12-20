using Discord.WebSocket;
using Microsoft.EntityFrameworkCore;
using Newtonsoft.Json;
using RevCord.Miscellaneous;
using RevCord.Schema.DiscordModels;
using RevCord.Services;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Threading.Tasks;

namespace RevCord.Commands
{
    public class Pull
    {
        private static readonly HashSet<ulong> ActiveDiscordServers = new();
        private static readonly object LockObj = new();

        public static async Task Execute(SocketSlashCommand cmd)
        {
            var guild = (cmd.Channel as SocketGuildChannel)?.Guild;
            if (guild is null)
            {
                await cmd.ReplyWithEmbedAsync("Server Error", "This command can only be executed inside a Discord server.", ephemeral: true, color: Utilities.RevCordDanger());
                return;
            }

            try
            {
                var guildUser = (cmd.User as SocketGuildUser) ?? guild.GetUser(cmd.User.Id);
                bool isAuthorized = guild.OwnerId == cmd.User.Id
                    || (guildUser?.GuildPermissions.Administrator ?? false)
                    || (Config.OwnerDiscordId.HasValue && Config.OwnerDiscordId.Value == cmd.User.Id);

                if (!isAuthorized)
                {
                    await cmd.ReplyWithEmbedAsync("Permission Error", "Only the server owner or a server Administrator can run `/pull`.", ephemeral: true, color: Utilities.RevCordDanger());
                    return;
                }

                if (string.IsNullOrWhiteSpace(Config.ClientId) || string.IsNullOrWhiteSpace(Config.ClientSecret))
                {
                    await cmd.ReplyWithEmbedAsync("Configuration Error", "DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET are not configured in `.env`.", ephemeral: true, color: Utilities.RevCordDanger());
                    return;
                }

                using var database = new Database();
                var serverEntry = await database.servers.FirstOrDefaultAsync(x => x.guildid == guild.Id);
                if (serverEntry is null)
                {
                    await cmd.ReplyWithEmbedAsync("Server Error", $"This Guild ID (`{guild.Id}`) is not registered in the {Config.AppName} database.", ephemeral: true, color: Utilities.RevCordDanger());
                    return;
                }

                if (!string.IsNullOrWhiteSpace(serverEntry.banned))
                {
                    await cmd.ReplyWithEmbedAsync("Server Banned", $"This server is suspended: {serverEntry.banned}", ephemeral: true, color: Utilities.RevCordDanger());
                    return;
                }

                bool hasMembers = await database.members.AnyAsync(x => x.server == guild.Id);
                if (!hasMembers)
                {
                    await cmd.ReplyWithEmbedAsync("No Members", "No verified members are backed up for this server yet.", ephemeral: true, color: Utilities.RevCordDanger());
                    return;
                }

                bool alreadyRunning;
                lock (LockObj)
                {
                    alreadyRunning = ActiveDiscordServers.Contains(guild.Id);
                    if (!alreadyRunning)
                        ActiveDiscordServers.Add(guild.Id);
                }

                if (alreadyRunning)
                {
                    await cmd.ReplyWithEmbedAsync("Pull In Progress", "A member pull is already running for this server. Please wait.", ephemeral: true);
                    return;
                }

                await JoinUsersToGuild(cmd, database, serverEntry);
            }
            catch (Exception e)
            {
                lock (LockObj)
                {
                    ActiveDiscordServers.Remove(guild.Id);
                }
                await e.LogErrorAsync();
                await cmd.SendEmbedAsync("Migration Error", "An unexpected error occurred while restoring members. Please check logs and try again.", color: Utilities.RevCordDanger());
            }
        }

        private static async Task JoinUsersToGuild(SocketSlashCommand cmd, Database database, Schema.Server server)
        {
            ulong guildId = server.guildid!.Value;
            int memberCount = 0;
            int successfulPullCount = 0;
            int removedInvalidCount = 0;

            try
            {
                await cmd.ReplyWithEmbedAsync("Migration Started", $"Pulling verified members into this server from {Config.AppName}...", color: Utilities.RevCordBlurple());

                var members = await database.members
                    .Where(m => m.server == guildId)
                    .ToListAsync();

                foreach (var member in members)
                {
                    memberCount++;
                    var addResult = await cmd.AddUserToGuild(member, server);

                    if (addResult != HttpStatusCode.OK)
                    {
                        var refreshStatus = await RefreshUserToken(member, database);
                        if (refreshStatus == HttpStatusCode.Unauthorized || refreshStatus == HttpStatusCode.BadRequest)
                        {
                            database.members.Remove(member);
                            await database.SaveChangesAsync();
                            removedInvalidCount++;
                            continue;
                        }
                        if (refreshStatus != HttpStatusCode.OK)
                            continue;

                        if (await cmd.AddUserToGuild(member, server) != HttpStatusCode.OK)
                            continue;
                    }

                    successfulPullCount++;
                    await Task.Delay(75);
                }

                string summary = $"Restored **{successfulPullCount}** out of **{memberCount}** backed-up members.";
                if (removedInvalidCount > 0)
                    summary += $"\nCleaned up **{removedInvalidCount}** revoked/expired authorizations.";

                await cmd.SendEmbedAsync("Migration Complete", summary, color: Utilities.RevCordEmerald());
            }
            finally
            {
                lock (LockObj)
                {
                    ActiveDiscordServers.Remove(guildId);
                }
            }
        }

        private static async Task<HttpStatusCode> RefreshUserToken(Schema.Member member, Database database)
        {
            for (int attempt = 0; attempt < 3; attempt++)
            {
                var form = new Dictionary<string, string>
                {
                    ["client_id"] = Config.ClientId,
                    ["client_secret"] = Config.ClientSecret,
                    ["grant_type"] = "refresh_token",
                    ["refresh_token"] = member.refresh_token,
                    ["redirect_uri"] = Config.RedirectUri,
                };

                using var request = new HttpRequestMessage(HttpMethod.Post, "https://discord.com/api/v10/oauth2/token")
                {
                    Content = new FormUrlEncodedContent(form)
                };

                using var response = await Extensions.SharedHttp.SendAsync(request);
                if (response.StatusCode == HttpStatusCode.TooManyRequests)
                {
                    int waitMs = await Extensions.ParseRetryAfterMsAsync(response);
                    await Task.Delay(waitMs);
                    continue;
                }

                if (!response.IsSuccessStatusCode)
                    return response.StatusCode;

                string raw = await response.Content.ReadAsStringAsync();
                var result = JsonConvert.DeserializeObject<API.RefreshTokenInfo>(raw);
                if (result is null || string.IsNullOrEmpty(result.access_token) || string.IsNullOrEmpty(result.refresh_token))
                    return HttpStatusCode.BadRequest;

                member.access_token = result.access_token;
                member.refresh_token = result.refresh_token;
                await database.SaveChangesAsync();
                return HttpStatusCode.OK;
            }
            return HttpStatusCode.TooManyRequests;
        }
    }
}
