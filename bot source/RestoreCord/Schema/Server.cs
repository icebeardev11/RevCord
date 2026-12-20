using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RevCord.Schema
{
    [Table("servers")]
    public class Server
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int id { get; set; }
        public string owner { get; set; }
        public string name { get; set; }
        public ulong? guildid { get; set; }
        public ulong? roleid { get; set; }
        public string redirecturl { get; set; }
        public string pic { get; set; }
        public bool vpncheck { get; set; }
        public string webhook { get; set; }
        public string banned { get; set; }
    }
}
