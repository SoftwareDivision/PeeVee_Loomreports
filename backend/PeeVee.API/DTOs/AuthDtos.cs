using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.DTOs
{
    public class LoginDto
    {
        [Required]
        [EmailAddress]
        public required string Email { get; set; }

        [Required]
        public required string Password { get; set; }
    }

    public class RegisterDto
    {
        [Required]
        public required string Name { get; set; }

        [Required]
        [EmailAddress]
        public required string Email { get; set; }

        [Required]
        [MinLength(6)]
        public required string Password { get; set; }

        public int RoleId { get; set; }
    }

    public class UserDto
    {
        public int Id { get; set; }
        public required string Name { get; set; }
        public required string Email { get; set; }
        public int? RoleId { get; set; }
        public required string RoleName { get; set; }
        public required string Status { get; set; }
        public string Token { get; set; } = null!;
        public DateTime LastActive { get; set; }
        public List<UserPermissionDto> Permissions { get; set; } = new List<UserPermissionDto>();
    }

    public class UserPermissionDto
    {
        public required string PageName { get; set; }
        public required string Route { get; set; }
        public bool CanView { get; set; }
        public bool CanEdit { get; set; }
        public bool CanDelete { get; set; }
    }

    public class UpdateUserDto
    {
        public required string Name { get; set; }
        public int RoleId { get; set; }
        public required string Status { get; set; }
    }
}
