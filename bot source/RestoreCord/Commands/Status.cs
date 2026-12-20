using Discord.WebSocket;
using Microsoft.EntityFrameworkCore;
using RevCord.Miscellaneous;
using RevCord.Services;
using System;
using System.Threading.Tasks;

namespace RevCord.Commands
{
    public class Status
    {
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
                using var db = new Database();
                var server = await db.servers.FirstOrDefaultAsync(x => x.guildid == guild.Id);
                if (server is null)
                {
                    await cmd.ReplyWithEmbedAsync(
                        "Not Linked",
                        $"This Guild ID (`{guild.Id}`) is not linked in your {Config.AppName} dashboard yet.",
                        ephemeral: true,
                        color: Utilities.RevCordDanger());
                    return;
                }

                int memberCount = await db.members.CountAsync(x => x.server == guild.Id);
                string verifyLink = $"{Config.AppUrl}/verify/{Uri.EscapeDataString(server.owner)}/{Uri.EscapeDataString(server.name)}";
                string roleText = server.roleid.HasValue ? $"<@&{server.roleid.Value}> (`{server.roleid.Value}`)" : "None";
                string vpnText = server.vpncheck ? "Enabled" : "Disabled";
                string statusText = string.IsNullOrWhiteSpace(server.banned) ? "Active" : $"Banned ({server.banned})";

                string desc =
                    $"**Server Name:** `{server.name}`\n" +
                    $"**Status:** {statusText}\n" +
                    $"**Backed-Up Members:** `{memberCount}`\n" +
                    $"**Verified Role:** {roleText}\n" +
                    $"**Anti-VPN:** {vpnText}\n" +
                    $"**Verify Link:** {verifyLink}";

                await cmd.ReplyWithEmbedAsync($"{Config.AppName} Server Status", desc, ephemeral: true, color: Utilities.RevCordEmerald());
            }
            catch (Exception e)
            {
                await e.LogErrorAsync();
                await cmd.ReplyWithEmbedAsync("Error", "Could not retrieve server status.", ephemeral: true, color: Utilities.RevCordDanger());
            }
        }
    }
}
