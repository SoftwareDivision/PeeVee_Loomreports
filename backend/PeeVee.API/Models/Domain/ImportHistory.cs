using System;
using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class ImportHistory
    {
        [Key]
        public int Id { get; set; }

        [Required]
        [MaxLength(255)]
        public string FileName { get; set; } = string.Empty;

        public DateTime ImportedAt { get; set; } = DateTime.UtcNow;
    }
}
