using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models
{
    public class Role
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public required string Name { get; set; }

        public required string Description { get; set; }

        public ICollection<RolePermission> Permissions { get; set; } = new List<RolePermission>();
    }

    public class AppPage
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public required string Name { get; set; }

        [Required]
        public required string Route { get; set; } // e.g., "/reports/monthly-loom"
    }

    public class RolePermission
    {
        [Key]
        public int Id { get; set; }

        public int RoleId { get; set; }
        public required Role Role { get; set; }

        public int AppPageId { get; set; }
        public required AppPage AppPage { get; set; }

        public bool CanView { get; set; }
        public bool CanEdit { get; set; }
        public bool CanDelete { get; set; }
    }
}
