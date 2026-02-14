using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.DTOs
{
    public class LoginDto
    {
        [Required]
        [EmailAddress]
        public string Email { get; set; }

        [Required]
        public string Password { get; set; }
    }

    public class RegisterDto
    {
        [Required]
        public string Name { get; set; }

        [Required]
        [EmailAddress]
        public string Email { get; set; }

        [Required]
        [MinLength(6)]
        public string Password { get; set; }

        public int RoleId { get; set; }
    }

    public class UserDto
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Email { get; set; }
        public int? RoleId { get; set; }
        public string RoleName { get; set; }
        public string Status { get; set; }
        public string Token { get; set; }
        public DateTime LastActive { get; set; }
        public List<UserPermissionDto> Permissions { get; set; }
    }

    public class UserPermissionDto
    {
        public string PageName { get; set; }
        public string Route { get; set; }
        public bool CanView { get; set; }
        public bool CanEdit { get; set; }
        public bool CanDelete { get; set; }
    }

    public class UpdateUserDto
    {
        public string Name { get; set; }
        public int RoleId { get; set; }
        public string Status { get; set; }
    }
}
