using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using PeeVee.API.Services;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    [PeeVee.API.Attributes.PagePermission("Sort Master")]
    public class SortMasterController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IAuditService _audit;

        public SortMasterController(AppDbContext context, IAuditService audit)
        {
            _context = context;
            _audit = audit;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<SortMaster>>> GetSortMasters()
        {
            return await _context.SortMaster.ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<SortMaster>> GetSortMaster(int id)
        {
            var sortMaster = await _context.SortMaster.FindAsync(id);

            if (sortMaster == null)
            {
                return NotFound();
            }

            return sortMaster;
        }

        [HttpPost]
        public async Task<ActionResult<SortMaster>> PostSortMaster(SortMaster sortMaster)
        {
            _context.SortMaster.Add(sortMaster);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Create", $"Created Sort: SortNo={sortMaster.SortNo}");
            return CreatedAtAction("GetSortMaster", new { id = sortMaster.SortId }, sortMaster);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> PutSortMaster(int id, SortMaster sortMaster)
        {
            if (id != sortMaster.SortId)
            {
                return BadRequest();
            }

            _context.Entry(sortMaster).State = EntityState.Modified;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!SortMasterExists(id))
                {
                    return NotFound();
                }
                else
                {
                    throw;
                }
            }

            await _audit.LogAsync("Edit", $"Updated Sort ID={id}");
            return NoContent();
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteSortMaster(int id)
        {
            var sortMaster = await _context.SortMaster.FindAsync(id);
            if (sortMaster == null)
            {
                return NotFound();
            }

            _context.SortMaster.Remove(sortMaster);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Delete", $"Deleted Sort ID={id}, SortNo={sortMaster.SortNo}");
            return NoContent();
        }
        
        [HttpPost("bulk")]
        public async Task<ActionResult> PostBulkSortMasters(List<SortMaster> sorts)
        {
            if (sorts == null || !sorts.Any()) return BadRequest("No data");

            try
            {
                // Avoid duplicates by SortNo (case-insensitive check)
                var existingSortNos = await _context.SortMaster
                    .Select(s => s.SortNo)
                    .ToListAsync();
                
                var existingSortsSet = new HashSet<string>(existingSortNos, StringComparer.OrdinalIgnoreCase);

                var newSorts = sorts
                    .GroupBy(s => s.SortNo, StringComparer.OrdinalIgnoreCase) // handle client-side duplicates
                    .Select(g => g.First())
                    .Where(s => !existingSortsSet.Contains(s.SortNo))
                    .ToList();

                if (newSorts.Any())
                {
                    _context.SortMaster.AddRange(newSorts);
                    await _context.SaveChangesAsync();
                }

                if (newSorts.Any())
                    await _audit.LogAsync("Import", $"Bulk imported {newSorts.Count} sorts");
                return Ok(new { count = newSorts.Count, message = $"Imported {newSorts.Count} sorts" });
            }
            catch (Exception ex)
            {
                // Log the exception
                Console.WriteLine($"Error importing Sort Masters: {ex.Message}");
                if (ex.InnerException != null)
                {
                    Console.WriteLine($"Inner Exception: {ex.InnerException.Message}");
                }
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        [HttpPost("refresh")]
        public async Task<ActionResult> RefreshSortMasters()
        {
            // Placeholder for external DB refresh logic
            await _audit.LogAsync("Refresh", "Triggered Sort Master Refresh (Placeholder)");
            return Ok(new { message = "Refresh triggered successfully. External database integration pending." });
        }

        private bool SortMasterExists(int id)
        {
            return _context.SortMaster.Any(e => e.SortId == id);
        }
    }
}
