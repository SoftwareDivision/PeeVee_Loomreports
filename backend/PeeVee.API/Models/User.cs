using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models
{
    public class User
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public string Name { get; set; }

        [Required]
        [EmailAddress]
        public string Email { get; set; }

        [Required]
        public string PasswordHash { get; set; }

        public int? RoleId { get; set; }
        public Role Role { get; set; }

        public string Status { get; set; } = "Active"; // "Active", "Inactive"

        public DateTime LastActive { get; set; } = DateTime.UtcNow;

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
