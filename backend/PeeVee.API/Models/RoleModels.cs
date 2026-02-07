using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models
{
    public class Role
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public string Name { get; set; }

        public string Description { get; set; }

        public ICollection<RolePermission> Permissions { get; set; }
    }

    public class AppPage
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public string Name { get; set; }

        [Required]
        public string Route { get; set; } // e.g., "/reports/monthly-loom"
    }

    public class RolePermission
    {
        [Key]
        public int Id { get; set; }

        public int RoleId { get; set; }
        public Role Role { get; set; }

        public int AppPageId { get; set; }
        public AppPage AppPage { get; set; }

        public bool CanView { get; set; }
        public bool CanEdit { get; set; }
        public bool CanDelete { get; set; }
    }
}
