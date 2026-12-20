using Discord;
using Discord.WebSocket;
using Microsoft.EntityFrameworkCore;
using Newtonsoft.Json;
using RevCord.Schema.DiscordModels;
using RevCord.Services;
using System;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Threading.Tasks;

namespace RevCord.Miscellaneous
{
    public static class Extensions
    {
        public static readonly HttpClient SharedHttp = CreateHttpClient();

        private static HttpClient CreateHttpClient()
        {
            var client = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
            client.DefaultRequestHeaders.UserAgent.ParseAdd($"{Config.AppName}/2.0");
            return client;
        }

        public static async Task<int> ParseRetryAfterMsAsync(HttpResponseMessage response)
        {
            if (response.Headers.RetryAfter?.Delta is TimeSpan delta)
            {
                return Math.Clamp((int)Math.Ceiling(delta.TotalMilliseconds) + 150, 250, 60000);
            }
            if (response.Headers.TryGetValues("Retry-After", out var values))
            {
                string raw = values.FirstOrDefault();
                if (double.TryParse(raw, NumberStyles.Any, CultureInfo.InvariantCulture, out double seconds))
                {
                    return Math.Clamp((int)Math.Ceiling(seconds * 1000) + 150, 250, 60000);
                }
            }
            return 2000;
        }

        public static async Task<HttpStatusCode> AddUserToGuild(this SocketSlashCommand cmd, Schema.Member user, Schema.Server server)
        {
            for (int attempt = 0; attempt < 3; attempt++)
            {
                object body = server.roleid is null
                    ? new { access_token = user.access_token }
                    : new { access_token = user.access_token, roles = new[] { server.roleid.Value.ToString() } };

                using var request = new HttpRequestMessage(
                    HttpMethod.Put,
                    $"https://discord.com/api/v10/guilds/{server.guildid}/members/{user.userid}"
                );
                request.Headers.Authorization = new AuthenticationHeaderValue("Bot", Config.BotToken);
                request.Headers.TryAddWithoutValidation("X-RateLimit-Precision", "millisecond");
                request.Content = new StringContent(JsonConvert.SerializeObject(body), Encoding.UTF8, "application/json");

                using var response = await SharedHttp.SendAsync(request);
                if (response.StatusCode == HttpStatusCode.NoContent)
                    return HttpStatusCode.OK;

                if (response.StatusCode == HttpStatusCode.TooManyRequests)
                {
                    int waitMs = await ParseRetryAfterMsAsync(response);
                    await Task.Delay(waitMs);
                    continue;
                }

                if (response.IsSuccessStatusCode)
                {
                    string raw = await response.Content.ReadAsStringAsync();
                    var parsed = JsonConvert.DeserializeObject<API.JoinGuildInfo>(raw);
                    return parsed is null ? HttpStatusCode.BadRequest : HttpStatusCode.OK;
                }

                return response.StatusCode;
            }
            return HttpStatusCode.TooManyRequests;
        }

        public static async Task LogErrorAsync(this Exception e)
        {
            try
            {
                using var db = new Database();
                await db.AddAsync(new Schema.Log.Errors
                {
                    ErrorTime = DateTime.UtcNow,
                    Location = e.Source ?? Config.AppName,
                    Reason = e.Message ?? "Unknown error",
                    Name = e.TargetSite?.Name ?? "Unknown"
                });
                await db.SaveChangesAsync();
            }
            catch (DbUpdateException) { }
            catch (Exception) { }
        }

        public static async Task LogErrorAsync(this Exception e, SocketSlashCommand context)
        {
            await e.LogErrorAsync();
            try
            {
                await context.SendEmbedAsync("Application Error", $"Error logged to database.\nMessage: {e.Message}");
            }
            catch (Exception) { }
        }

        private static Embed BuildEmbed(SocketSlashCommand context, string title, string description, Color? color = null)
        {
            return new EmbedBuilder()
                .WithTitle(title)
                .WithDescription(description)
                .WithColor(color ?? Utilities.RevCordEmerald())
                .WithAuthor(Config.AppName, null, Config.AppUrl)
                .WithFooter($"Issued by: {context.User.Username} | {context.User.Id}", context.User.GetAvatarUrl())
                .WithCurrentTimestamp()
                .Build();
        }

        public static async Task SendEmbedAsync(this SocketSlashCommand context, string title, string description, int? deleteTimer = null, Color? color = null)
        {
            var embed = BuildEmbed(context, title, description, color);
            IUserMessage msg;
            try
            {
                msg = await context.FollowupAsync(embed: embed);
            }
            catch
            {
                msg = await context.Channel.SendMessageAsync(embed: embed);
            }

            if (msg is not null && deleteTimer is not null)
            {
                _ = Task.Run(async () =>
                {
                    await Task.Delay(deleteTimer.Value);
                    await msg.DeleteAsync();
                });
            }
        }

        public static async Task ReplyWithEmbedAsync(this SocketSlashCommand context, string title, string description, int? deleteTimer = null, bool ephemeral = false, Color? color = null)
        {
            var embed = BuildEmbed(context, title, description, color);
            await context.RespondAsync(embed: embed, ephemeral: ephemeral);
            if (deleteTimer is not null)
            {
                _ = Task.Run(async () =>
                {
                    await Task.Delay(deleteTimer.Value);
                    var msg = await context.GetOriginalResponseAsync();
                    if (msg is not null) await msg.DeleteAsync();
                });
            }
        }
    }

    public static class Utilities
    {
        public static Color RevCordEmerald() => new Color(16, 185, 129);
        public static Color RevCordDanger() => new Color(239, 68, 68);
        public static Color RevCordBlurple() => new Color(88, 101, 242);
    }
}
