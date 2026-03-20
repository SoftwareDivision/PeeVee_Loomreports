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
                // Get all incoming SortNos
                var incomingSortNos = sorts.Select(s => s.SortNo).ToList();

                // Get existing sorts that match the incoming SortNos
                var existingSorts = await _context.SortMaster
                    .Where(s => incomingSortNos.Contains(s.SortNo))
                    .ToListAsync();

                var existingMap = existingSorts.ToDictionary(s => s.SortNo, s => s, StringComparer.OrdinalIgnoreCase);

                int updatedCount = 0;
                int addedCount = 0;

                foreach (var incoming in sorts)
                {
                    if (string.IsNullOrWhiteSpace(incoming.SortNo)) continue;

                    if (existingMap.TryGetValue(incoming.SortNo, out var existing))
                    {
                        // Update existing (mapping all fields except primary key)
                        existing.WarpCount1 = incoming.WarpCount1;
                        existing.WarpYarnType1 = incoming.WarpYarnType1;
                        existing.WarpMaterial1 = incoming.WarpMaterial1;
                        existing.WarpBlendPer1 = incoming.WarpBlendPer1;
                        existing.WarpCount2 = incoming.WarpCount2;
                        existing.WarpYarnType2 = incoming.WarpYarnType2;
                        existing.WarpMaterial2 = incoming.WarpMaterial2;
                        existing.WarpBlendPer2 = incoming.WarpBlendPer2;
                        existing.WeftCount1 = incoming.WeftCount1;
                        existing.WeftYarnType1 = incoming.WeftYarnType1;
                        existing.WeftMaterial1 = incoming.WeftMaterial1;
                        existing.WeftBlendPer1 = incoming.WeftBlendPer1;
                        existing.WeftCount2 = incoming.WeftCount2;
                        existing.WeftYarnType2 = incoming.WeftYarnType2;
                        existing.WeftMaterial2 = incoming.WeftMaterial2;
                        existing.WeftBlendPer2 = incoming.WeftBlendPer2;
                        existing.WeftCount3 = incoming.WeftCount3;
                        existing.WeftYarnType3 = incoming.WeftYarnType3;
                        existing.WeftMaterial3 = incoming.WeftMaterial3;
                        existing.WeftBlendPer3 = incoming.WeftBlendPer3;
                        existing.EndsInch1 = incoming.EndsInch1;
                        existing.EndsInch2 = incoming.EndsInch2;
                        existing.ReedCount = incoming.ReedCount;
                        existing.NoOfEndsDent = incoming.NoOfEndsDent;
                        existing.PicksInch1 = incoming.PicksInch1;
                        existing.PicksInch2 = incoming.PicksInch2;
                        existing.PicksInch3 = incoming.PicksInch3;
                        existing.ReedSpace = incoming.ReedSpace;
                        existing.Weave = incoming.Weave;
                        existing.Direction = incoming.Direction;
                        existing.UnsizedGlm = incoming.UnsizedGlm;
                        existing.UnsizedGsm = incoming.UnsizedGsm;
                        existing.HsnCode = incoming.HsnCode;
                        existing.Remarks = incoming.Remarks;
                        
                        updatedCount++;
                    }
                        // Add new
                        incoming.SortId = 0;
                        _context.SortMaster.Add(incoming);
                        addedCount++;
                }

                await _context.SaveChangesAsync();
                await _audit.LogAsync("Import", $"Bulk import for sorts: {addedCount} added, {updatedCount} updated");

                return Ok(new { 
                    added = addedCount, 
                    updated = updatedCount, 
                    count = addedCount + updatedCount,
                    message = $"Successfully processed {addedCount + updatedCount} sorts ({addedCount} new, {updatedCount} updated)." 
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Error importing Sort Masters: {ex.Message}");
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
