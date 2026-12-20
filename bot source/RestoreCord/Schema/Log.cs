using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RevCord.Schema
{
    public class Log
    {
        [Table("errors")]
        public class Errors
        {
            [Key]
            [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
            public int ID { get; set; }

            public string Name { get; set; }
            public string Location { get; set; }
            public string Reason { get; set; }
            public DateTime ErrorTime { get; set; }
        }
    }
}
