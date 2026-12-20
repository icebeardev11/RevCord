using Microsoft.EntityFrameworkCore;
using RevCord.Schema;

namespace RevCord.Services
{
    public class Database : DbContext
    {
        private static string BuildConnectionString() =>
            $"server={Config.DbHost};port={Config.DbPort};user={Config.DbUser};database={Config.DbName};password={Config.DbPass};";

        protected override void OnConfiguring(DbContextOptionsBuilder options)
        {
            string conn = BuildConnectionString();
            options.UseMySql(conn, ServerVersion.AutoDetect(conn)).UseLazyLoadingProxies();
        }

        public DbSet<Schema.Log.Errors> Errors { get; set; }
        public DbSet<Member> members { get; set; }
        public DbSet<Server> servers { get; set; }
    }
}
