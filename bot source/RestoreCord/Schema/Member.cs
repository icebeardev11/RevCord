using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RevCord.Schema
{
    [Table("members")]
    public class Member
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int id { get; set; }
        public ulong userid { get; set; }
        public string access_token { get; set; }
        public string refresh_token { get; set; }
        public ulong? server { get; set; }
        public string ip { get; set; }
        public DateTime? verified_at { get; set; }
    }
}
