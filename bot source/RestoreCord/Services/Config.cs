using System;
using System.Collections.Generic;
using System.IO;

namespace RevCord.Services
{
    public static class Config
    {
        private static readonly Dictionary<string, string> EnvValues = LoadEnv();

        private static Dictionary<string, string> LoadEnv()
        {
            var dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            var dirs = new List<string> { Directory.GetCurrentDirectory(), AppContext.BaseDirectory };

            foreach (var start in dirs)
            {
                var current = new DirectoryInfo(start);
                for (int depth = 0; depth < 6 && current != null; depth++)
                {
                    string candidate = Path.Combine(current.FullName, ".env");
                    if (File.Exists(candidate))
                    {
                        foreach (string rawLine in File.ReadAllLines(candidate))
                        {
                            string line = rawLine.Trim();
                            if (string.IsNullOrEmpty(line) || line.StartsWith("#"))
                                continue;
                            int idx = line.IndexOf('=');
                            if (idx <= 0)
                                continue;
                            string key = line.Substring(0, idx).Trim();
                            string val = line.Substring(idx + 1).Trim();
                            if ((val.StartsWith("\"") && val.EndsWith("\"")) || (val.StartsWith("'") && val.EndsWith("'")))
                                val = val.Substring(1, val.Length - 2);
                            if (!string.IsNullOrEmpty(key) && !dict.ContainsKey(key))
                                dict[key] = val;
                        }
                        return dict;
                    }
                    current = current.Parent;
                }
            }
            return dict;
        }

        public static string Get(string key, string fallback = "")
        {
            string sys = Environment.GetEnvironmentVariable(key);
            if (!string.IsNullOrWhiteSpace(sys))
                return sys;
            if (EnvValues.TryGetValue(key, out string val) && !string.IsNullOrWhiteSpace(val))
                return val;
            return fallback;
        }

        public static string AppName => Get("APP_NAME", "RevCord");
        public static string AppUrl => Get("APP_URL", "http://localhost:8000").TrimEnd('/');
        public static string RedirectUri => $"{AppUrl}/auth/";

        public static string DbHost => Get("DB_HOST", "127.0.0.1");
        public static string DbPort => Get("DB_PORT", "3306");
        public static string DbName => Get("DB_NAME", "revcord");
        public static string DbUser => Get("DB_USER", "root");
        public static string DbPass => Get("DB_PASS", Properties.Resources.MySQLPass ?? "");

        public static string ClientId => Get("DISCORD_CLIENT_ID", Properties.Resources.ClientID ?? "");
        public static string ClientSecret => Get("DISCORD_CLIENT_SECRET", Properties.Resources.ClientSecret ?? "");
        public static string BotToken => Get("DISCORD_BOT_TOKEN", Properties.Resources.Token ?? "");

        public static ulong? OwnerDiscordId =>
            ulong.TryParse(Get("OWNER_DISCORD_ID"), out ulong id) ? id : null;
    }
}
