using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using PeeVee.API.Models.DTOs;
using PeeVee.API.Services;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    [PeeVee.API.Attributes.PagePermission("Role Management")]
    public class RolesController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IAuditService _audit;

        public RolesController(AppDbContext context, IAuditService audit)
        {
            _context = context;
            _audit = audit;
        }

        // GET: api/Roles
        [HttpGet]
        public async Task<ActionResult<IEnumerable<RoleDto>>> GetRoles()
        {
            var roleEntities = await _context.Roles
                .Include(r => r.Permissions)
                .ThenInclude(p => p.AppPage)
                .ToListAsync();

            var roleDtos = roleEntities.Select(r => new RoleDto
            {
                Id = r.Id,
                Name = r.Name,
                Description = r.Description,
                Permissions = r.Permissions.Select(p => new RolePermissionDto
                {
                    Id = p.Id,
                    RoleId = p.RoleId,
                    AppPageId = p.AppPageId,
                    AppPage = p.AppPage != null ? new AppPageDto
                    {
                        Id = p.AppPage.Id,
                        Name = p.AppPage.Name,
                        Route = p.AppPage.Route
                    } : null!,
                    CanView = p.CanView,
                    CanEdit = p.CanEdit,
                    CanDelete = p.CanDelete
                }).ToList()
            }).ToList();

            return roleDtos;
        }

        // GET: api/Roles/5
        [HttpGet("{id}")]
        public async Task<ActionResult<RoleDto>> GetRole(int id)
        {
            var role = await _context.Roles
                .Include(r => r.Permissions)
                .ThenInclude(p => p.AppPage)
                .FirstOrDefaultAsync(r => r.Id == id);

            if (role == null)
            {
                return NotFound();
            }

            var roleDto = new RoleDto
            {
                Id = role.Id,
                Name = role.Name,
                Description = role.Description,
                Permissions = role.Permissions.Select(p => new RolePermissionDto
                {
                    Id = p.Id,
                    RoleId = p.RoleId,
                    AppPageId = p.AppPageId,
                    AppPage = p.AppPage != null ? new AppPageDto
                    {
                        Id = p.AppPage.Id,
                        Name = p.AppPage.Name,
                        Route = p.AppPage.Route
                    } : null!,
                    CanView = p.CanView,
                    CanEdit = p.CanEdit,
                    CanDelete = p.CanDelete
                }).ToList()
            };

            return roleDto;
        }

        // POST: api/Roles
        [HttpPost]
        public async Task<ActionResult<RoleDto>> PostRole([FromBody] CreateRoleDto roleDto)
        {
            var role = new Roles
            {
                Name = roleDto.Name,
                Description = roleDto.Description
            };

            _context.Roles.Add(role);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Create", $"Created role '{role.Name}'");

            // Return the created role as DTO
            var createdRoleDto = new RoleDto
            {
                Id = role.Id,
                Name = role.Name,
                Description = role.Description,
                Permissions = new List<RolePermissionDto>()
            };

            return CreatedAtAction(nameof(GetRole), new { id = role.Id }, createdRoleDto);
        }

        // PUT: api/Roles/5
        [HttpPut("{id}")]
        public async Task<IActionResult> PutRole(int id, [FromBody] CreateRoleDto roleDto)
        {
            var role = await _context.Roles.FindAsync(id);
            if (role == null)
            {
                return NotFound();
            }

            role.Name = roleDto.Name;
            role.Description = roleDto.Description;

            _context.Entry(role).State = EntityState.Modified;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!RoleExists(id))
                {
                    return NotFound();
                }
                else
                {
                    throw;
                }
            }

            await _audit.LogAsync("Edit", $"Updated role '{role.Name}' (ID={id})");
            return NoContent();
        }

        // DELETE: api/Roles/5
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteRole(int id)
        {
            var role = await _context.Roles.FindAsync(id);
            if (role == null)
            {
                return NotFound();
            }

            _context.Roles.Remove(role);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Delete", $"Deleted role '{role.Name}' (ID={id})");
            return NoContent();
        }

        // POST: api/Roles/Permissions
        [HttpPost("Permissions")]
        public async Task<IActionResult> UpdatePermissions([FromBody] List<UpdateRolePermissionDto> permissions)
        {
            if (permissions == null || !permissions.Any())
            {
                return BadRequest("No permissions provided.");
            }

            foreach (var permDto in permissions)
            {
                var existing = await _context.RolePermissions
                    .FirstOrDefaultAsync(p => p.RoleId == permDto.RoleId && p.AppPageId == permDto.AppPageId);

                if (existing != null)
                {
                    existing.CanView = permDto.CanView;
                    existing.CanEdit = permDto.CanEdit;
                    existing.CanDelete = permDto.CanDelete;
                }
                else
                {
                    var newPerm = new RolePermissions
                    {
                        RoleId = permDto.RoleId,
                        AppPageId = permDto.AppPageId,
                        CanView = permDto.CanView,
                        CanEdit = permDto.CanEdit,
                        CanDelete = permDto.CanDelete
                    };
                    _context.RolePermissions.Add(newPerm);
                }
            }

            await _context.SaveChangesAsync();

            await _audit.LogAsync("Edit", $"Updated permissions for {permissions.Count} role-page entries");
            return Ok();
        }

        private bool RoleExists(int id)
        {
            return _context.Roles.Any(e => e.Id == id);
        }
    }
}
