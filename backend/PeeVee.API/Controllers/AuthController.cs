using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using PeeVee.API.Data;
using PeeVee.API.DTOs;
using PeeVee.API.Models.Domain;
using PeeVee.API.Services;
using System.Security.Cryptography;
using System.Text;
using System.Security.Claims;
using System.IdentityModel.Tokens.Jwt;
using Microsoft.IdentityModel.Tokens;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class AuthController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IConfiguration _configuration;
        private readonly IAuditService _audit;

        public AuthController(AppDbContext context, IConfiguration configuration, IAuditService audit)
        {
            _context = context;
            _configuration = configuration;
            _audit = audit;
        }

        [HttpPost("register")]
        [Authorize(Roles = "Administrator")]
        public async Task<IActionResult> Register(RegisterDto registerDto)
        {
            if (await _context.Users.AnyAsync(u => u.Email == registerDto.Email))
            {
                return BadRequest("Email already exists");
            }

            var user = new Users
            {
                Name = registerDto.Name,
                Email = registerDto.Email.ToLower(),
                RoleId = registerDto.RoleId,
                Status = "Active",
                CreatedAt = DateTime.UtcNow,
                LastActive = DateTime.UtcNow,
                PasswordHash = HashPassword(registerDto.Password) // Standardized to SHA256
            };

            _context.Users.Add(user);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Create", $"Registered new user '{user.Name}' ({user.Email})");
            return Ok(new { message = "User registered successfully" });
        }

        [HttpPost("logout")]
        [Authorize]
        public async Task<IActionResult> Logout()
        {
            await _audit.LogAsync("Logout", "User logged out");
            return Ok(new { message = "Logged out successfully" });
        }

        [HttpPost("login")]
        public async Task<ActionResult<UserDto>> Login(LoginDto loginDto)
        {
            var user = await _context.Users
                .Include(u => u.Role)
                .SingleOrDefaultAsync(x => x.Email == loginDto.Email.ToLower());

            if (user == null) return Unauthorized("Invalid credentials");

            var hashedPassword = HashPassword(loginDto.Password);
            if (user.PasswordHash != hashedPassword) return Unauthorized("Invalid credentials");

            user.LastActive = DateTime.UtcNow;

            // Log the login event
            _context.UserLogs.Add(new UserLog
            {
                UserId = user.Id,
                Action = "Login",
                Details = $"User '{user.Name}' logged in",
                IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "Unknown",
                Timestamp = DateTime.UtcNow
            });

            await _context.SaveChangesAsync();

            // Fetch user's role permissions for frontend
            var permissions = await _context.RolePermissions
                .Where(rp => rp.RoleId == user.RoleId)
                .Include(rp => rp.AppPage)
                .Select(rp => new UserPermissionDto
                {
                    PageName = rp.AppPage.Name,
                    Route = rp.AppPage.Route,
                    CanView = rp.CanView,
                    CanEdit = rp.CanEdit,
                    CanDelete = rp.CanDelete
                })
                .ToListAsync();

            return new UserDto
            {
                Id = user.Id,
                Name = user.Name,
                Email = user.Email,
                RoleId = user.RoleId,
                RoleName = user.Role?.Name ?? "User",
                Status = user.Status,
                LastActive = user.LastActive,
                Token = CreateToken(user),
                Permissions = permissions
            };
        }

        private string HashPassword(string password)
        {
            using var sha256 = SHA256.Create();
            var hashedBytes = sha256.ComputeHash(Encoding.UTF8.GetBytes(password));
            return Convert.ToBase64String(hashedBytes);
        }

        private string CreateToken(Users user)
        {
            var claims = new List<Claim>
            {
                new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new Claim(ClaimTypes.Name, user.Name),
                new Claim(ClaimTypes.Email, user.Email),
                new Claim(ClaimTypes.Role, user.Role?.Name ?? "User")
            };

            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_configuration["Jwt:Key"]!));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var tokenDescriptor = new SecurityTokenDescriptor
            {
                Subject = new ClaimsIdentity(claims),
                Expires = DateTime.UtcNow.AddDays(1),
                SigningCredentials = creds,
                Issuer = _configuration["Jwt:Issuer"],
                Audience = _configuration["Jwt:Audience"]
            };

            var tokenHandler = new JwtSecurityTokenHandler();
            var token = tokenHandler.CreateToken(tokenDescriptor);

            return tokenHandler.WriteToken(token);
        }
    }
}
