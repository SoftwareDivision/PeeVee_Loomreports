using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class Roles
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public string Name { get; set; }

        public string Description { get; set; }

        public virtual ICollection<RolePermissions> Permissions { get; set; }
    }
}
