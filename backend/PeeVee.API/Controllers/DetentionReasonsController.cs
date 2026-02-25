using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using PeeVee.API.Services;

namespace PeeVee.API.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class DetentionReasonsController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IAuditService _audit;

        public DetentionReasonsController(AppDbContext context, IAuditService audit)
        {
            _context = context;
            _audit = audit;
        }

        // GET: api/DetentionReasons
        [HttpGet]
        public async Task<ActionResult<IEnumerable<DetentionReason>>> GetReasons()
        {
            return await _context.DetentionReasons
                .Where(r => r.IsActive)
                .OrderBy(r => r.Sequence)
                .ToListAsync();
        }

        // POST: api/DetentionReasons
        [HttpPost]
        public async Task<ActionResult<DetentionReason>> CreateReason(DetentionReason reason)
        {
            // Set sequence to last + 1
            var maxSeq = await _context.DetentionReasons.MaxAsync(r => (int?)r.Sequence) ?? 0;
            reason.Sequence = maxSeq + 1;
            reason.IsActive = true;

            _context.DetentionReasons.Add(reason);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Create", $"Created detention reason '{reason.ReasonName}'");
            return CreatedAtAction(nameof(GetReasons), new { id = reason.Id }, reason);
        }

        // PUT: api/DetentionReasons/reorder
        [HttpPut("reorder")]
        public async Task<IActionResult> ReorderReasons(List<int> orderedIds)
        {
            var reasons = await _context.DetentionReasons.ToListAsync();
            for (int i = 0; i < orderedIds.Count; i++)
            {
                var reason = reasons.FirstOrDefault(r => r.Id == orderedIds[i]);
                if (reason != null)
                {
                    reason.Sequence = i + 1;
                }
            }
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Edit", $"Reordered {orderedIds.Count} detention reasons");
            return NoContent();
        }

        // PUT: api/DetentionReasons/{id}
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateReason(int id, DetentionReason reason)
        {
            if (id != reason.Id) return BadRequest();

            var existing = await _context.DetentionReasons.FindAsync(id);
            if (existing == null) return NotFound();

            existing.ReasonName = reason.ReasonName;
            existing.ExcludeFromTotal = reason.ExcludeFromTotal;
            // existing.Sequence = reason.Sequence; // Sequence handled by Reorder

            await _context.SaveChangesAsync();

            await _audit.LogAsync("Edit", $"Updated detention reason '{existing.ReasonName}' (ID={id})");
            return NoContent();
        }

        // DELETE: api/DetentionReasons/{id}
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteReason(int id)
        {
            var reason = await _context.DetentionReasons.FindAsync(id);
            if (reason == null) return NotFound();

            // Soft delete
            reason.IsActive = false;
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Delete", $"Soft-deleted detention reason '{reason.ReasonName}' (ID={id})");
            return NoContent();
        }
    }
}
