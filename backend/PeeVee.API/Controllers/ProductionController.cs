using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using PeeVee.API.Repositories;
using PeeVee.API.Services;
using PeeVee.API.Specifications;
using PeeVee.API.DTOs;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    //[Authorize]
   // [PeeVee.API.Attributes.PagePermission("Daily Production Data")]
    public class ProductionController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IRepository<DailyProduction> _productionRepo;
        private readonly IAuditService _audit;

        public ProductionController(AppDbContext context, IRepository<DailyProduction> productionRepo, IAuditService audit)
        {
            _context = context;
            _productionRepo = productionRepo;
            _audit = audit;
        }

        // GET: api/Production
        [HttpGet]
        public async Task<ActionResult<IEnumerable<DailyProduction>>> GetProductions([FromQuery] DateTime? date, [FromQuery] string? shift)
        {
            var spec = new ProductionFilterSpecification(date, shift);
            var productions = await _productionRepo.ListAsync(spec);
            return Ok(productions);
        }

        // POST: api/Production/upload
        [HttpPost("upload")]
        public async Task<ActionResult> UploadProduction(ProductionUploadRequestDto request)
        {
            if (request == null || request.Productions == null || !request.Productions.Any())
            {
                return BadRequest("No data provided");
            }

            if (string.IsNullOrWhiteSpace(request.FileName))
            {
                return BadRequest("Filename is missing.");
            }

            // Check if file has already been imported
            if (await _context.ImportHistories.AnyAsync(h => h.FileName == request.FileName))
            {
                return BadRequest($"The file '{request.FileName}' has already been imported. Please do not upload duplicate files.");
            }

            var productions = request.Productions;

            var uploadedSorts = productions
                .Where(p => !string.IsNullOrWhiteSpace(p.SortNo))
                .Select(p => p.SortNo.Trim())
                .Distinct()
                .ToList();

            var validSorts = await _context.SortMaster
                .Where(s => uploadedSorts.Contains(s.SortNo))
                .Select(s => s.SortNo)
                .ToListAsync();

            var invalidSorts = uploadedSorts.Except(validSorts, StringComparer.OrdinalIgnoreCase).ToList();
            if (invalidSorts.Any())
            {
                return BadRequest($"Sort No/Style not present in Sort Master: {string.Join(", ", invalidSorts)}");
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
                    var shiftName = group.Key.ShiftName;

                    // Validation: Cannot import data for the currently running shift
                    // We only check this if the data is being uploaded for TODAY.
                    // If uploading for past dates, it's allowed.
                    if (date.Date == DateTime.Today)
                    {
                        var shiftMaster = await _context.ShiftMaster.FirstOrDefaultAsync(s => s.ShiftName == shiftName);
                        if (shiftMaster != null && shiftMaster.StartTime.HasValue && shiftMaster.EndTime.HasValue)
                        {
                            var now = DateTime.Now.TimeOfDay;
                            var start = shiftMaster.StartTime.Value;
                            var end = shiftMaster.EndTime.Value;
                            bool isRunning = false;

                            if (start <= end)
                            {
                                // Normal shift (e.g., 08:00 to 16:00)
                                if (now >= start && now <= end)
                                {
                                    isRunning = true;
                                }
                            }
                            else
                            {
                                // Cross-day shift (e.g., 22:00 to 06:00)
                                if (now >= start || now <= end)
                                {
                                    isRunning = true;
                                }
                            }

                            if (isRunning)
                            {
                                return BadRequest($"Cannot import data for currently running shift: {shiftName}");
                            }
                        }
                    }

                    // Optional: Clear existing data for this shift/date to prevent duplicates
                    var existing = await _context.DailyProduction
                        .Where(p => p.ProductionDate == date && p.ShiftName == shiftName)
                        .ToListAsync();
                    
                    if (existing.Any())
                    {
                        _context.DailyProduction.RemoveRange(existing);
                    }
                    
                    await _context.DailyProduction.AddRangeAsync(group.ToList());
                }

                await _context.SaveChangesAsync();
                
                // Log the import to prevent duplicate file uploads in the future
                _context.ImportHistories.Add(new ImportHistory
                {
                    FileName = request.FileName,
                    ImportedAt = DateTime.UtcNow
                });
                await _context.SaveChangesAsync();

                await transaction.CommitAsync();
                
                await _audit.LogAsync("Import", $"Uploaded {productions.Count} production records for {groups.Count} shift(s)");
                return Ok(new { count = productions.Count, message = "Production data uploaded successfully" });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        // PUT: api/Production/{id}
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateProduction(int id, DailyProduction production)
        {
            if (id != production.ProductionId)
            {
                return BadRequest("Production ID mismatch");
            }

            var existingProduction = await _context.DailyProduction.FindAsync(id);
            if (existingProduction == null)
            {
                return NotFound($"Production record with ID {id} not found.");
            }

            // Update fields
            existingProduction.LoomNo = production.LoomNo;
            existingProduction.SortNo = production.SortNo;
            existingProduction.BeamNo = production.BeamNo;
            existingProduction.RPM = production.RPM;
            existingProduction.Efficiency = production.Efficiency;
            existingProduction.RunMinutes = production.RunMinutes;
            existingProduction.StopMinutes = production.StopMinutes;
            existingProduction.ProductionPick = production.ProductionPick;
            existingProduction.ProductionMeters = production.ProductionMeters;
            // Note: We typically don't allow updating Date/Shift/Id here unless specifically requested, 
            // as those define the record's identity in this context.

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!ProductionExists(id))
                {
                    return NotFound();
                }
                else
                {
                    throw;
                }
            }

            await _audit.LogAsync("Edit", $"Updated production record ID={id}, Loom={production.LoomNo}");
            return NoContent();
        }

        // DELETE: api/Production/{id}
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteProduction(int id)
        {
            var production = await _context.DailyProduction.FindAsync(id);
            if (production == null)
            {
                return NotFound();
            }

            _context.DailyProduction.Remove(production);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Delete", $"Deleted production record ID={id}, Loom={production.LoomNo}");
            return NoContent();
        }

        private bool ProductionExists(int id)
        {
            return _context.DailyProduction.Any(e => e.ProductionId == id);
        }
    }
}
