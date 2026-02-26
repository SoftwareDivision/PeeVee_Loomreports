using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.DTOs
{
    public class CreateRoleDto
    {
        [Required]
        public required string Name { get; set; }
        public required string Description { get; set; }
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
        public required string Name { get; set; }
        public required string Description { get; set; }
        public List<RolePermissionDto> Permissions { get; set; } = new List<RolePermissionDto>();
    }

    public class RolePermissionDto
    {
        public int Id { get; set; }
        public int RoleId { get; set; }
        public int AppPageId { get; set; }
        public required AppPageDto AppPage { get; set; } // Simplified AppPage
        public bool CanView { get; set; }
        public bool CanEdit { get; set; }
        public bool CanDelete { get; set; }
    }

    public class AppPageDto
    {
        public int Id { get; set; }
        public required string Name { get; set; }
        public required string Route { get; set; }
    }
}
