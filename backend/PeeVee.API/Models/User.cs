using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models
{
    public class User
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public required string Name { get; set; }

        [Required]
        [EmailAddress]
        public required string Email { get; set; }

        [Required]
        public required string PasswordHash { get; set; }

        public int? RoleId { get; set; }
        public required Role Role { get; set; }

        public string Status { get; set; } = "Active"; // "Active", "Inactive"

        public DateTime LastActive { get; set; } = DateTime.UtcNow;

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
