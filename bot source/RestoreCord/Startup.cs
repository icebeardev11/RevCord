using Discord;
using Discord.WebSocket;
using Microsoft.Extensions.DependencyInjection;
using RevCord.Services;
using System;
using System.Threading;
using System.Threading.Tasks;

namespace RevCord
{
    class Startup
    {
        private readonly DiscordShardedClient _client;

        internal static async Task Main() => await new Startup().RunAsync();

        private Startup()
        {
            _client = new DiscordShardedClient(new DiscordSocketConfig
            {
                LogLevel = LogSeverity.Info,
                AlwaysDownloadUsers = true,
                GatewayIntents = GatewayIntents.AllUnprivileged,
                UseSystemClock = false,
            });
        }

        private async Task RunAsync()
        {
            if (string.IsNullOrWhiteSpace(Config.BotToken))
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine($"[{Config.AppName}] DISCORD_BOT_TOKEN is missing. Copy .env.example to .env and configure your Discord bot token.");
                Console.ResetColor();
                return;
            }

            var services = new ServiceCollection();
            ConfigureServices(services);
            var provider = services.BuildServiceProvider();

            try
            {
                using var db = new Database();
                bool connected = await db.Database.CanConnectAsync();
                Console.WriteLine(connected
                    ? $"[{Config.AppName}] Database connection verified ({Config.DbName}@{Config.DbHost})."
                    : $"[{Config.AppName}] Warning: Could not connect to MySQL database ({Config.DbName}@{Config.DbHost}). Verify .env and revcord_db_schema.sql.");
            }
            catch (Exception ex)
            {
                Console.ForegroundColor = ConsoleColor.Yellow;
                Console.WriteLine($"[{Config.AppName}] Database check failed: {ex.Message}");
                Console.ResetColor();
            }

            provider.GetRequiredService<Log>();
            provider.GetRequiredService<Custom>();
            provider.GetRequiredService<Command>();

            await _client.LoginAsync(TokenType.Bot, Config.BotToken);
            await _client.StartAsync();
            await Task.Delay(Timeout.Infinite);
        }

        private void ConfigureServices(IServiceCollection services)
        {
            services.AddDbContext<Database>()
                .AddSingleton(_client)
                .AddSingleton<Command>()
                .AddSingleton<Custom>()
                .AddSingleton<Log>()
                .AddSingleton(new Random());
        }
    }
}
