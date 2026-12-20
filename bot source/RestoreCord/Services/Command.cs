using Discord;
using Discord.Net;
using Discord.WebSocket;
using Newtonsoft.Json;
using RevCord.Miscellaneous;
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace RevCord.Services
{
    public class Command
    {
        private readonly DiscordShardedClient _client;
        private int _commandsRegistered = 0;

        public Command(DiscordShardedClient discord)
        {
            _client = discord;
            _client.ShardReady += RegisterCommands;
            _client.InteractionCreated += HandleSlashCommandAsync;
        }

        private async Task RegisterCommands(DiscordSocketClient arg)
        {
            if (Interlocked.Exchange(ref _commandsRegistered, 1) == 1)
                return;

            var commands = new List<ApplicationCommandProperties>
            {
                new SlashCommandBuilder()
                    .WithName("pull")
                    .WithDescription("Restore all verified RevCord members into this server.")
                    .Build(),
                new SlashCommandBuilder()
                    .WithName("status")
                    .WithDescription("Check RevCord backup status and verified member count for this server.")
                    .Build(),
                new SlashCommandBuilder()
                    .WithName("shutdown")
                    .WithDescription("Shut down the RevCord bot gracefully (bot owner only).")
                    .Build(),
            };

            try
            {
                await _client.Rest.BulkOverwriteGlobalCommands(commands.ToArray());
                Console.WriteLine($"[{Config.AppName}] Registered global slash commands (/pull, /status, /shutdown).");
            }
            catch (ApplicationCommandException exception)
            {
                var json = JsonConvert.SerializeObject(exception.Error, Formatting.Indented);
                Console.WriteLine(json);
            }
        }

        private async Task HandleSlashCommandAsync(SocketInteraction arg)
        {
            if (arg is SocketSlashCommand commandInteraction)
            {
                _ = MySlashCommandHandler(commandInteraction);
            }
            await Task.CompletedTask;
        }

        private async Task MySlashCommandHandler(SocketSlashCommand interaction)
        {
            try
            {
                switch (interaction.Data.Name)
                {
                    case "pull":
                        await Commands.Pull.Execute(interaction);
                        break;
                    case "status":
                        await Commands.Status.Execute(interaction);
                        break;
                    case "shutdown":
                        await new Commands.Staff.Owner().Kill(interaction, _client);
                        break;
                }
            }
            catch (Exception ex)
            {
                await ex.LogErrorAsync();
            }
        }
    }
}
