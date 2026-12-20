using Discord;
using Discord.WebSocket;
using System;
using System.Threading.Tasks;

namespace RevCord.Services
{
    public class Log
    {
        private readonly DiscordShardedClient _discord;

        public Log(DiscordShardedClient discord)
        {
            _discord = discord;
            _discord.Log += LogHandler;
        }

        private static Task LogHandler(LogMessage message)
        {
            Console.ForegroundColor = message.Severity switch
            {
                LogSeverity.Critical or LogSeverity.Error => ConsoleColor.Red,
                LogSeverity.Warning => ConsoleColor.Yellow,
                LogSeverity.Info => ConsoleColor.White,
                _ => ConsoleColor.Gray,
            };
            Console.WriteLine($"{DateTime.Now} [{message.Severity}] {message.Source}: {message.Message} {message.Exception}");
            Console.ResetColor();
            return Task.CompletedTask;
        }
    }
}
