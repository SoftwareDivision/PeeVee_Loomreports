using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models.Domain
{
    public class UserLog
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public int UserId { get; set; }

        [ForeignKey("UserId")]
        public virtual Users User { get; set; } = null!;

        [Required]
        [MaxLength(50)]
        public required string Action { get; set; } // Login, Logout, Import, Edit, Delete, etc.

        [MaxLength(500)]
        public required string Details { get; set; } // Human-readable description

        [MaxLength(50)]
        public required string IpAddress { get; set; }

        public DateTime Timestamp { get; set; } = DateTime.UtcNow;
    }
}
