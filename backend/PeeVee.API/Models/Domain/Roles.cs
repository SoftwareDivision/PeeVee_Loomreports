using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class Roles
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public required string Name { get; set; }

        public required string Description { get; set; }

        public virtual ICollection<RolePermissions> Permissions { get; set; } = new List<RolePermissions>();
    }
}
