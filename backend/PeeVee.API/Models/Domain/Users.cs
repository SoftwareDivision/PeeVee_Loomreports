using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models.Domain
{
    public class Users
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public string Name { get; set; }

        [Required]
        public string Email { get; set; }

        [Required]
        public string PasswordHash { get; set; }

        [Required]
        public string Status { get; set; }

        public DateTime LastActive { get; set; }

        public DateTime CreatedAt { get; set; }

        public int? RoleId { get; set; }

        [ForeignKey("RoleId")]
        public virtual Roles Role { get; set; }
    }
}
