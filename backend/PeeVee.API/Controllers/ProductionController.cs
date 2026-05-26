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
        public async Task<ActionResult<IEnumerable<DailyProduction>>> GetProductions([FromQuery] DateOnly? date, [FromQuery] string? shift)
        {
            var spec = new ProductionFilterSpecification(date, shift);
            var productions = await _productionRepo.ListAsync(spec);
            return Ok(productions);
        }

        // DEBUG: api/Production/debug-state
        [HttpGet("debug-state")]
        [AllowAnonymous]
        public async Task<ActionResult> GetDebugState()
        {
            var importHistory = await _context.ImportHistories
                .OrderByDescending(h => h.ImportedAt)
                .ToListAsync();
            
            var productionCount = await _context.DailyProduction.CountAsync();
            
            var recentProductions = await _context.DailyProduction
                .OrderByDescending(p => p.CreatedAt)
                .Take(10)
                .ToListAsync();

            return Ok(new
            {
                importHistoryCount = importHistory.Count,
                importHistory = importHistory.Select(h => new { h.FileName, h.ImportedAt }).ToList(),
                productionCount = productionCount,
                recentProductions = recentProductions.Select(p => new { 
                    p.ProductionDate, 
                    p.ShiftName, 
                    p.LoomNo, 
                    p.CreatedAt 
                }).ToList()
            });
        }

        // DEBUG: api/Production/clear-import-history
        [HttpPost("clear-import-history")]
        [AllowAnonymous]
        public async Task<ActionResult> ClearImportHistory()
        {
            var count = await _context.ImportHistories.CountAsync();
            _context.ImportHistories.RemoveRange(_context.ImportHistories);
            await _context.SaveChangesAsync();
            
            return Ok(new { message = $"Cleared {count} import history records" });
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
                .Select(p => p.SortNo!.Trim())
                .Distinct()
                .ToList();

            var allDbSorts = await _context.SortMaster
                .ToListAsync();

            var validSortsCleaned = allDbSorts
                .Where(s => !string.IsNullOrWhiteSpace(s.SortNo))
                .Select(s => s.SortNo.Trim())
                .ToList();

            var invalidSorts = uploadedSorts.Except(validSortsCleaned, StringComparer.OrdinalIgnoreCase).ToList();
            if (invalidSorts.Any())
            {
                return BadRequest($"Sort No/Style not present in Sort Master: {string.Join(", ", invalidSorts)}");
            }

            // Map SortMasters to quickly find EPI/PPI
            var sortMasterLookup = allDbSorts
                .Where(s => !string.IsNullOrWhiteSpace(s.SortNo))
                .GroupBy(s => s.SortNo.Trim(), StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

            // Populate EPI/PPI
            foreach (var prod in productions)
            {
                if (!string.IsNullOrWhiteSpace(prod.SortNo) && sortMasterLookup.TryGetValue(prod.SortNo.Trim(), out var sm))
                {
                    prod.EPI = (sm.EndsInch1 ?? 0) + (sm.EndsInch2 ?? 0);
                    prod.PPI = (sm.PicksInch1 ?? 0) + (sm.PicksInch2 ?? 0) + (sm.PicksInch3 ?? 0);
                }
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
                    if (date == DateOnly.FromDateTime(DateTime.Now))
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

                // Create Snapshots for historical accuracy
                await CreateSortSnapshots(productions, sortMasterLookup);

                await _context.SaveChangesAsync();
                
                await transaction.CommitAsync();
                
                // Log the import to prevent duplicate file uploads in the future - only after successful commit
                _context.ImportHistories.Add(new ImportHistory
                {
                    FileName = request.FileName,
                    ImportedAt = DateTime.Now
                });
                await _context.SaveChangesAsync();

                await _audit.LogAsync("Import", $"Uploaded {productions.Count} production records for {groups.Count} shift(s)");
                return Ok(new { count = productions.Count, message = "Production data uploaded successfully" });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        // POST: api/Production/upload-bulk
        [HttpPost("upload-bulk")]
        public async Task<ActionResult> UploadBulkProduction(List<ProductionUploadRequestDto> requests)
        {
            if (requests == null || !requests.Any())
            {
                return BadRequest("No files provided");
            }

            var allProductions = new List<DailyProduction>();
            var fileNamesToLog = new List<string>();

            foreach (var req in requests)
            {
                if (req.Productions == null || !req.Productions.Any())
                {
                    return BadRequest($"No data provided in file {req.FileName}");
                }
                if (string.IsNullOrWhiteSpace(req.FileName))
                {
                    return BadRequest("A filename is missing.");
                }

                if (await _context.ImportHistories.AnyAsync(h => h.FileName == req.FileName))
                {
                    return BadRequest($"The file '{req.FileName}' has already been imported. Please do not upload duplicate files.");
                }

                allProductions.AddRange(req.Productions);
                fileNamesToLog.Add(req.FileName);
            }

            var uploadedSorts = allProductions
                .Where(p => !string.IsNullOrWhiteSpace(p.SortNo))
                .Select(p => p.SortNo!.Trim())
                .Distinct()
                .ToList();

            var allDbSorts = await _context.SortMaster
                .ToListAsync();

            var validSortsCleaned = allDbSorts
                .Where(s => !string.IsNullOrWhiteSpace(s.SortNo))
                .Select(s => s.SortNo.Trim())
                .ToList();

            var invalidSorts = uploadedSorts.Except(validSortsCleaned, StringComparer.OrdinalIgnoreCase).ToList();
            if (invalidSorts.Any())
            {
                return BadRequest($"Sort No/Style not present in Sort Master: {string.Join(", ", invalidSorts)}");
            }

            // Map SortMasters to quickly find EPI/PPI
            var sortMasterLookup = allDbSorts
                .Where(s => !string.IsNullOrWhiteSpace(s.SortNo))
                .GroupBy(s => s.SortNo.Trim(), StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

            // Populate EPI/PPI
            foreach (var prod in allProductions)
            {
                if (!string.IsNullOrWhiteSpace(prod.SortNo) && sortMasterLookup.TryGetValue(prod.SortNo.Trim(), out var sm))
                {
                    prod.EPI = (sm.EndsInch1 ?? 0) + (sm.EndsInch2 ?? 0);
                    prod.PPI = (sm.PicksInch1 ?? 0) + (sm.PicksInch2 ?? 0) + (sm.PicksInch3 ?? 0);
                }
            }

            using var transaction = await _context.Database.BeginTransactionAsync();
            try 
            {
                var groups = allProductions.GroupBy(p => new { p.ProductionDate, p.ShiftName }).ToList();
                
                foreach (var group in groups)
                {
                    var date = group.Key.ProductionDate;
                    var shiftName = group.Key.ShiftName;

                    if (date == DateOnly.FromDateTime(DateTime.Now))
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
                                if (now >= start && now <= end) isRunning = true;
                            }
                            else
                            {
                                if (now >= start || now <= end) isRunning = true;
                            }

                            if (isRunning)
                            {
                                return BadRequest($"Cannot import data for currently running shift: {shiftName}");
                            }
                        }
                    }

                    var existing = await _context.DailyProduction
                        .Where(p => p.ProductionDate == date && p.ShiftName == shiftName)
                        .ToListAsync();
                    
                    if (existing.Any())
                    {
                        _context.DailyProduction.RemoveRange(existing);
                    }
                    
                    await _context.DailyProduction.AddRangeAsync(group.ToList());
                }

                // Create Snapshots for historical accuracy
                await CreateSortSnapshots(allProductions, sortMasterLookup);

                await _context.SaveChangesAsync();
                
                await transaction.CommitAsync();
                
                // Log the import to prevent duplicate file uploads in the future - only after successful commit
                foreach (var fileName in fileNamesToLog)
                {
                    _context.ImportHistories.Add(new ImportHistory
                    {
                        FileName = fileName,
                        ImportedAt = DateTime.Now
                    });
                }
                await _context.SaveChangesAsync();
                
                await _audit.LogAsync("Import", $"Uploaded {allProductions.Count} production records for {groups.Count} shift(s) from {fileNamesToLog.Count} files");
                return Ok(new { count = allProductions.Count, message = "Production data uploaded successfully" });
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
            existingProduction.EPI = production.EPI;
            existingProduction.PPI = production.PPI;
            existingProduction.WarpCmpx = production.WarpCmpx;
            existingProduction.WeftCmpx = production.WeftCmpx;
            existingProduction.TotalCmpx = production.TotalCmpx;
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

        // DELETE: api/Production/shift-data
        [HttpDelete("shift-data")]
        public async Task<IActionResult> DeleteShiftData([FromQuery] DateOnly date, [FromQuery] string shift)
        {
            if (string.IsNullOrWhiteSpace(shift))
            {
                return BadRequest("Shift name is required.");
            }

            // 1. Delete production records
            var productions = await _context.DailyProduction
                .Where(p => p.ProductionDate == date && p.ShiftName == shift)
                .ToListAsync();

            if (!productions.Any())
            {
                return NotFound($"No production data found for {date} Shift {shift}.");
            }

            _context.DailyProduction.RemoveRange(productions);

            // 2. Delete relevant import history to allow re-import
            // Patterns: "DD.MM.YY X.csv" and "yyyy-MM-dd_Shift.xlsx"
            var dateStrXlsx = date.ToString("yyyy-MM-dd");
            var dateStrCsv = date.ToString("dd.MM.yy");
            
            var possibleFileNames = new List<string>
            {
                $"{dateStrXlsx}_{shift}.xlsx",
                $"{dateStrXlsx}_{shift}.xls",
                $"{dateStrCsv} {shift}.csv"
            };

            var historyToDelete = await _context.ImportHistories
                .Where(h => possibleFileNames.Contains(h.FileName))
                .ToListAsync();

            if (historyToDelete.Any())
            {
                _context.ImportHistories.RemoveRange(historyToDelete);
            }

            await _context.SaveChangesAsync();

            await _audit.LogAsync("Delete", $"Deleted {productions.Count} production records for {date} Shift {shift} (and cleared matching import history)");
            
            return Ok(new { 
                message = $"Deleted {productions.Count} records and cleared matching import history.",
                clearedHistoryCount = historyToDelete.Count
            });
        }

        // DELETE: api/Production/{id}

        private async Task CreateSortSnapshots(IEnumerable<DailyProduction> productions, Dictionary<string, SortMaster> sortLookup)
        {
            var snapshots = new List<SortAssignmentSnapshot>();
            foreach (var prod in productions)
            {
                if (string.IsNullOrWhiteSpace(prod.SortNo) || !sortLookup.TryGetValue(prod.SortNo.Trim(), out var sm))
                    continue;

                snapshots.Add(new SortAssignmentSnapshot
                {
                    ProductionDate = prod.ProductionDate,
                    ShiftName = prod.ShiftName,
                    LoomNo = prod.LoomNo,
                    SortNo = prod.SortNo,
                    // Technical Details from SortMaster
                    WarpCount1 = sm.WarpCount1,
                    WarpYarnType1 = sm.WarpYarnType1,
                    WarpMaterial1 = sm.WarpMaterial1,
                    WarpBlendPer1 = sm.WarpBlendPer1,
                    WarpCount2 = sm.WarpCount2,
                    WarpYarnType2 = sm.WarpYarnType2,
                    WarpMaterial2 = sm.WarpMaterial2,
                    WarpBlendPer2 = sm.WarpBlendPer2,
                    WeftCount1 = sm.WeftCount1,
                    WeftYarnType1 = sm.WeftYarnType1,
                    WeftMaterial1 = sm.WeftMaterial1,
                    WeftBlendPer1 = sm.WeftBlendPer1,
                    WeftCount2 = sm.WeftCount2,
                    WeftYarnType2 = sm.WeftYarnType2,
                    WeftMaterial2 = sm.WeftMaterial2,
                    WeftBlendPer2 = sm.WeftBlendPer2,
                    WeftCount3 = sm.WeftCount3,
                    WeftYarnType3 = sm.WeftYarnType3,
                    WeftMaterial3 = sm.WeftMaterial3,
                    WeftBlendPer3 = sm.WeftBlendPer3,
                    EndsInch1 = sm.EndsInch1,
                    EndsInch2 = sm.EndsInch2,
                    ReedCount = sm.ReedCount,
                    NoOfEndsDent = sm.NoOfEndsDent,
                    PicksInch1 = sm.PicksInch1,
                    PicksInch2 = sm.PicksInch2,
                    PicksInch3 = sm.PicksInch3,
                    ReedSpace = sm.ReedSpace,
                    Weave = sm.Weave,
                    Direction = sm.Direction,
                    UnsizedGlm = sm.UnsizedGlm,
                    UnsizedGsm = sm.UnsizedGsm,
                    HsnCode = sm.HsnCode,
                    Remarks = sm.Remarks
                });
            }

            if (snapshots.Any())
            {
                // Clear existing snapshots for the same Date/Shift to prevent unique constraint violation
                var groups = snapshots.GroupBy(s => new { s.ProductionDate, s.ShiftName }).ToList();
                foreach (var g in groups)
                {
                    var existing = await _context.SortAssignmentSnapshots
                        .Where(s => s.ProductionDate == g.Key.ProductionDate && s.ShiftName == g.Key.ShiftName)
                        .ToListAsync();
                    if (existing.Any()) _context.SortAssignmentSnapshots.RemoveRange(existing);
                }
                
                await _context.SortAssignmentSnapshots.AddRangeAsync(snapshots);
            }
        }

        private bool ProductionExists(int id)
        {
            return _context.DailyProduction.Any(e => e.ProductionId == id);
        }
    }
}
