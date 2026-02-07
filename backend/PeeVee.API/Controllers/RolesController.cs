using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Models;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class RolesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public RolesController(AppDbContext context)
        {
            _context = context;
        }

        // GET: api/Roles
        [HttpGet]
        public async Task<ActionResult<IEnumerable<Role>>> GetRoles()
        {
            return await _context.Roles.Include(r => r.Permissions).ThenInclude(p => p.AppPage).ToListAsync();
        }

        // GET: api/Roles/5
        [HttpGet("{id}")]
        public async Task<ActionResult<Role>> GetRole(int id)
        {
            var role = await _context.Roles
                .Include(r => r.Permissions)
                .ThenInclude(p => p.AppPage)
                .FirstOrDefaultAsync(r => r.Id == id);

            if (role == null)
            {
                return NotFound();
            }

            return role;
        }

        // POST: api/Roles
        [HttpPost]
        public async Task<ActionResult<Role>> PostRole(Role role)
        {
            _context.Roles.Add(role);
            await _context.SaveChangesAsync();

            return CreatedAtAction("GetRole", new { id = role.Id }, role);
        }

        // PUT: api/Roles/5
        [HttpPut("{id}")]
        public async Task<IActionResult> PutRole(int id, Role role)
        {
            if (id != role.Id)
            {
                return BadRequest();
            }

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

            return NoContent();
        }

        // POST: api/Roles/Permissions
        [HttpPost("Permissions")]
        public async Task<IActionResult> UpdatePermissions(List<RolePermission> permissions)
        {
            if (permissions == null || !permissions.Any())
            {
                return BadRequest("No permissions provided.");
            }

            // Simple strategy: remove existing permissions for these roles/pages and add new ones
            // Actually, better to update if exists, add if not.
            
            foreach (var perm in permissions)
            {
                var existing = await _context.RolePermissions
                    .FirstOrDefaultAsync(p => p.RoleId == perm.RoleId && p.AppPageId == perm.AppPageId);

                if (existing != null)
                {
                    existing.CanView = perm.CanView;
                    existing.CanEdit = perm.CanEdit;
                    existing.CanDelete = perm.CanDelete;
                }
                else
                {
                    _context.RolePermissions.Add(perm);
                }
            }

            await _context.SaveChangesAsync();
            return Ok();
        }

        private bool RoleExists(int id)
        {
            return _context.Roles.Any(e => e.Id == id);
        }
    }
}
