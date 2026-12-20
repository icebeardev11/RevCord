using Discord.WebSocket;
using RevCord.Miscellaneous;
using RevCord.Services;
using System;
using System.Threading.Tasks;

namespace RevCord.Commands.Staff
{
    public class Owner
    {
        public async Task Kill(SocketSlashCommand cmd, DiscordShardedClient client)
        {
            if (!Config.OwnerDiscordId.HasValue || cmd.User.Id != Config.OwnerDiscordId.Value)
            {
                await cmd.ReplyWithEmbedAsync("Permission Denied", "Only the configured bot owner (`OWNER_DISCORD_ID`) can shut down the bot.", ephemeral: true, color: Utilities.RevCordDanger());
                return;
            }

            try
            {
                await cmd.ReplyWithEmbedAsync("Shutdown Started", $"Shutting down {Config.AppName} bot gracefully...", ephemeral: true, color: Utilities.RevCordBlurple());
                await client.StopAsync();
                Environment.Exit(0);
            }
            catch (Exception e)
            {
                await e.LogErrorAsync(cmd);
            }
        }
    }
}
