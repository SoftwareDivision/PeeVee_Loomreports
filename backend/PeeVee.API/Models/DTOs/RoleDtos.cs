using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.DTOs
{
    public class CreateRoleDto
    {
        [Required]
        public string Name { get; set; }
        public string Description { get; set; }
    }

    public class UpdateRolePermissionDto
    {
        [Required]
        public int RoleId { get; set; }

        [Required]
        public int AppPageId { get; set; }

        public bool CanView { get; set; }
        public bool CanEdit { get; set; }
        public bool CanDelete { get; set; }
    }

    public class RoleDto
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Description { get; set; }
        public List<RolePermissionDto> Permissions { get; set; }
    }

    public class RolePermissionDto
    {
        public int Id { get; set; }
        public int RoleId { get; set; }
        public int AppPageId { get; set; }
        public AppPageDto AppPage { get; set; } // Simplified AppPage
        public bool CanView { get; set; }
        public bool CanEdit { get; set; }
        public bool CanDelete { get; set; }
    }

    public class AppPageDto
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Route { get; set; }
    }
}
