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
    [PeeVee.API.Attributes.PagePermission("Loom Master")]
    public class LoomMasterController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IAuditService _audit;

        public LoomMasterController(AppDbContext context, IAuditService audit)
        {
            _context = context;
            _audit = audit;
        }

        // GET: api/LoomMaster
        [HttpGet]
        public async Task<ActionResult<IEnumerable<LoomMaster>>> GetLoomMasters()
        {
            return await _context.LoomMaster.ToListAsync();
        }

        // GET: api/LoomMaster/5
        [HttpGet("{id}")]
        public async Task<ActionResult<LoomMaster>> GetLoomMaster(int id)
        {
            var loomMaster = await _context.LoomMaster.FindAsync(id);

            if (loomMaster == null)
            {
                return NotFound();
            }

            return loomMaster;
        }

        // POST: api/LoomMaster
        [HttpPost]
        public async Task<ActionResult<LoomMaster>> PostLoomMaster(LoomMaster loomMaster)
        {
            _context.LoomMaster.Add(loomMaster);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Create", $"Created Loom: LoomNo={loomMaster.LoomNo}");
            return CreatedAtAction("GetLoomMaster", new { id = loomMaster.LoomId }, loomMaster);
        }

        // PUT: api/LoomMaster/5
        [HttpPut("{id}")]
        public async Task<IActionResult> PutLoomMaster(int id, LoomMaster loomMaster)
        {
            if (id != loomMaster.LoomId)
            {
                return BadRequest();
            }

            _context.Entry(loomMaster).State = EntityState.Modified;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!LoomMasterExists(id))
                {
                    return NotFound();
                }
                else
                {
                    throw;
                }
            }

            await _audit.LogAsync("Edit", $"Updated Loom ID={id}");
            return NoContent();
        }

        // DELETE: api/LoomMaster/5
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteLoomMaster(int id)
        {
            var loomMaster = await _context.LoomMaster.FindAsync(id);
            if (loomMaster == null)
            {
                return NotFound();
            }

            _context.LoomMaster.Remove(loomMaster);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Delete", $"Deleted Loom ID={id}, LoomNo={loomMaster.LoomNo}");
            return NoContent();
        }
        
        // POST: api/LoomMaster/bulk
        [HttpPost("bulk")]
        public async Task<ActionResult> PostBulkLoomMasters([FromBody] List<LoomMaster> looms)
        {
            if (looms == null || !looms.Any())
            {
                return BadRequest(new { message = "No data provided" });
            }

            // Validate each loom entry
            foreach (var loom in looms)
            {
                if (string.IsNullOrWhiteSpace(loom.LoomNo))
                {
                    return BadRequest(new { message = "LoomNo is required for each entry" });
                }
            }

            // Filter duplicates in the incoming list based on LoomNo
            looms = looms.GroupBy(l => l.LoomNo).Select(g => g.First()).ToList();

            var existingLooms = await _context.LoomMaster.ToListAsync();
            int addedCount = 0;
            int updatedCount = 0;

            foreach (var loom in looms)
            {
                var existing = existingLooms.FirstOrDefault(l => l.LoomNo == loom.LoomNo);
                if (existing != null)
                {
                    // Update existing
                    existing.NoOfFrames = loom.NoOfFrames;
                    existing.Ags = loom.Ags;
                    existing.LoomType = loom.LoomType;
                    existing.LoomWidth = loom.LoomWidth;
                    existing.WvgShed = loom.WvgShed;
                    _context.Entry(existing).State = EntityState.Modified;
                    updatedCount++;
                }
                else
                {
                    // Add new
                    loom.LoomId = 0;
                    _context.LoomMaster.Add(loom);
                    addedCount++;
                }
            }

            await _context.SaveChangesAsync();

            await _audit.LogAsync("Import", $"Bulk import: Added {addedCount}, Updated {updatedCount} looms");
            
            return Ok(new { 
                addedCount, 
                updatedCount, 
                message = $"Successfully processed {looms.Count} records. (Added: {addedCount}, Updated: {updatedCount})" 
            });
        }

        private bool LoomMasterExists(int id)
        {
            return _context.LoomMaster.Any(e => e.LoomId == id);
        }
    }
}
