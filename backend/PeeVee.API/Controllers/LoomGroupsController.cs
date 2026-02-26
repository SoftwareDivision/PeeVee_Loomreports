using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using PeeVee.API.Services;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class LoomGroupsController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IAuditService _audit;

        public LoomGroupsController(AppDbContext context, IAuditService audit)
        {
            _context = context;
            _audit = audit;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<LoomGroups>>> GetGroups()
        {
            return await _context.LoomGroups.ToListAsync();
        }

        [HttpPost]
        public async Task<ActionResult<LoomGroups>> CreateGroup(LoomGroups group)
        {
            group.CreatedAt = DateTime.UtcNow;
            group.UpdatedAt = DateTime.UtcNow;
            _context.LoomGroups.Add(group);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Create", $"Created loom group '{group.GroupName}'");
            return CreatedAtAction(nameof(GetGroups), new { id = group.GroupId }, group);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateGroup(int id, LoomGroups group)
        {
            if (id != group.GroupId) return BadRequest();

            group.UpdatedAt = DateTime.UtcNow;
            _context.Entry(group).State = EntityState.Modified;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!GroupExists(id)) return NotFound();
                else throw;
            }

            await _audit.LogAsync("Edit", $"Updated loom group '{group.GroupName}' (ID={id})");
            return NoContent();
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteGroup(int id)
        {
            var group = await _context.LoomGroups.FindAsync(id);
            if (group == null) return NotFound();

            _context.LoomGroups.Remove(group);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Delete", $"Deleted loom group '{group.GroupName}' (ID={id})");
            return NoContent();
        }

        private bool GroupExists(int id)
        {
            return _context.LoomGroups.Any(e => e.GroupId == id);
        }
    }
}
