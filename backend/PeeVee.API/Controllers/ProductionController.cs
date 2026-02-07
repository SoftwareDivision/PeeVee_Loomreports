using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Models;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ProductionController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ProductionController(AppDbContext context)
        {
            _context = context;
        }

        // GET: api/Production
        [HttpGet]
        public async Task<ActionResult<IEnumerable<DailyProduction>>> GetProductions([FromQuery] DateTime? date, [FromQuery] string? shift)
        {
            var query = _context.DailyProduction.AsQueryable();

            if (date.HasValue)
            {
                query = query.Where(p => p.ProductionDate.Date == date.Value.Date);
            }

            if (!string.IsNullOrEmpty(shift))
            {
                query = query.Where(p => p.ShiftName == shift);
            }

            return await query.ToListAsync();
        }

        // POST: api/Production/upload
        [HttpPost("upload")]
        public async Task<ActionResult> UploadProduction(List<DailyProduction> productions)
        {
            if (productions == null || !productions.Any())
            {
                return BadRequest("No data provided");
            }

            // In a real scenario, you might want to replace data for the same date/shift/loom, 
            // or perform an upsert. For simplicity, we'll just add.
            // But to avoid duplicates if re-uploading, maybe delete existing for that day/shift first?
            
            // Let's implement a simple strategy:
            // 1. Identify distinct Date+Shift combinations in the upload
            // 2. Delete existing records for those Date+Shift combinations (optional, or just append)
            // The previous conversation mentioned "Unique record per loom per shift per date".
            
            using var transaction = await _context.Database.BeginTransactionAsync();
            try 
            {
                var groups = productions.GroupBy(p => new { p.ProductionDate, p.ShiftName }).ToList();
                
                foreach (var group in groups)
                {
                    var date = group.Key.ProductionDate;
                    var shift = group.Key.ShiftName;

                    // Optional: Clear existing data for this shift/date to prevent duplicates
                    var existing = await _context.DailyProduction
                        .Where(p => p.ProductionDate == date && p.ShiftName == shift)
                        .ToListAsync();
                    
                    if (existing.Any())
                    {
                        _context.DailyProduction.RemoveRange(existing);
                    }
                    
                    await _context.DailyProduction.AddRangeAsync(group.ToList());
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                
                return Ok(new { count = productions.Count, message = "Production data uploaded successfully" });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }
    }
}
