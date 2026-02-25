using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models.Domain
{
    public class UserLog
    {
        [Key]
        public int Id { get; set; }

        public int? UserId { get; set; } // Nullable to allow System/Anonymous actions

        [ForeignKey("UserId")]
        public virtual Users? User { get; set; }

        [Required]
        [MaxLength(50)]
        public string Action { get; set; } // Login, Logout, Import, Edit, Delete, etc.

        public string Details { get; set; } // Human-readable description

        [MaxLength(50)]
        public string IpAddress { get; set; }

        public DateTime Timestamp { get; set; } = DateTime.UtcNow;
    }
}
