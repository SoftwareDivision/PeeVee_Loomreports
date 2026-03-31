using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using PeeVee.API.DTOs;
using PeeVee.API.Services;
using System.Net.Http.Json;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    [PeeVee.API.Attributes.PagePermission("Loom Status")]
    public class LoomStatusController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IAuditService _audit;
        private readonly IHttpClientFactory _httpClientFactory;

        public LoomStatusController(AppDbContext context, IAuditService audit, IHttpClientFactory httpClientFactory)
        {
            _context = context;
            _audit = audit;
            _httpClientFactory = httpClientFactory;
        }

        // GET: api/loomstatus
        [HttpGet]
        public async Task<ActionResult<IEnumerable<LoomStatusDto>>> GetLoomStatuses(
            [FromQuery] DateOnly? date = null,
            [FromQuery] string? shift = null,
            [FromQuery] int? loomNo = null,
            [FromQuery] string? sortNo = null)
        {
            try
            {
                Console.WriteLine($"[LoomStatus] API called - date: {date?.ToString() ?? "null"}, shift: {shift ?? "null"}, loomNo: {loomNo?.ToString() ?? "null"}, sortNo: {sortNo ?? "null"}");
                
                var query = _context.LoomStatus
                    .Include(ls => ls.LoomMaster)
                    .AsQueryable();

                // Apply filters
                if (date.HasValue)
                {
                    query = query.Where(ls => ls.ProductionDate == date.Value);
                }
                else
                {
                    // If no date specified, get the most recent production date
                    var maxDate = await _context.LoomStatus
                        .MaxAsync(ls => (DateOnly?)ls.ProductionDate);
                    
                    if (maxDate.HasValue)
                    {
                        Console.WriteLine($"[LoomStatus] No date provided, using most recent: {maxDate.Value:yyyy-MM-dd}");
                        query = query.Where(ls => ls.ProductionDate == maxDate.Value);
                    }
                }

                // Filter by shift if provided
                if (!string.IsNullOrWhiteSpace(shift))
                {
                    query = query.Where(ls => ls.Shift == shift);
                }

                if (loomNo.HasValue)
                {
                    query = query.Where(ls => ls.LoomNo == loomNo.Value);
                }

                if (!string.IsNullOrWhiteSpace(sortNo))
                {
                    query = query.Where(ls => ls.SortNo.Contains(sortNo));
                }

                var loomStatuses = await query
                    .OrderByDescending(ls => ls.ProductionDate)
                    .ThenBy(ls => ls.LoomNo)
                    .Select(ls => new LoomStatusDto
                    {
                        LoomStatusId = ls.LoomStatusId,
                        ProductionDate = ls.ProductionDate,
                        Shift = ls.Shift,
                        LoomNo = ls.LoomNo,
                        SortNo = ls.SortNo,
                        EPI = ls.EPI,
                        PPI = ls.PPI,
                        Description = ls.Description,
                        CreatedAt = ls.CreatedAt,
                        UpdatedAt = ls.UpdatedAt,
                        LoomShed = ls.LoomMaster != null ? ls.LoomMaster.WvgShed : null,
                        LoomType = ls.LoomMaster != null ? ls.LoomMaster.LoomType : null
                    })
                    .ToListAsync();

                Console.WriteLine($"[LoomStatus] Returning {loomStatuses.Count} records");
                
                return Ok(loomStatuses);
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[LoomStatus] ERROR: {ex.Message}");
                Console.WriteLine($"[LoomStatus] Stack trace: {ex.StackTrace}");
                
                // Return detailed error in development
                return StatusCode(500, new 
                { 
                    message = $"Internal server error: {ex.Message}",
                    type = ex.GetType().Name
                });
            }
        }

        // GET: api/loomstatus/by-date/2024-01-15
        [HttpGet("by-date/{date}")]
        public async Task<ActionResult<IEnumerable<LoomStatusDto>>> GetLoomStatusByDate(DateOnly date)
        {
            var loomStatuses = await _context.LoomStatus
                .Include(ls => ls.LoomMaster)
                .Where(ls => ls.ProductionDate == date)
                .OrderBy(ls => ls.LoomNo)
                .Select(ls => new LoomStatusDto
                {
                    LoomStatusId = ls.LoomStatusId,
                    ProductionDate = ls.ProductionDate,
                    LoomNo = ls.LoomNo,
                    SortNo = ls.SortNo,
                    EPI = ls.EPI,
                    PPI = ls.PPI,
                    Description = ls.Description,
                    CreatedAt = ls.CreatedAt,
                    UpdatedAt = ls.UpdatedAt,
                    LoomShed = ls.LoomMaster != null ? ls.LoomMaster.WvgShed : null,
                    LoomType = ls.LoomMaster != null ? ls.LoomMaster.LoomType : null
                })
                .ToListAsync();

            return Ok(loomStatuses);
        }

        // GET: api/loomstatus/5
        [HttpGet("{id}")]
        public async Task<ActionResult<LoomStatusWithDetailsDto>> GetLoomStatus(int id)
        {
            var loomStatus = await _context.LoomStatus
                .Include(ls => ls.LoomMaster)
                .Include(ls => ls.SortMaster)
                .FirstOrDefaultAsync(ls => ls.LoomStatusId == id);

            if (loomStatus == null)
            {
                return NotFound();
            }

            var result = new LoomStatusWithDetailsDto
            {
                LoomStatusId = loomStatus.LoomStatusId,
                ProductionDate = loomStatus.ProductionDate,
                LoomNo = loomStatus.LoomNo,
                SortNo = loomStatus.SortNo,
                EPI = loomStatus.EPI,
                PPI = loomStatus.PPI,
                Description = loomStatus.Description,
                CreatedAt = loomStatus.CreatedAt,
                UpdatedAt = loomStatus.UpdatedAt,
                LoomShed = loomStatus.LoomMaster?.WvgShed,
                LoomType = loomStatus.LoomMaster?.LoomType,
                SortDetails = loomStatus.SortMaster != null ? new SortMasterDto
                {
                    SortId = loomStatus.SortMaster.SortId,
                    SortNo = loomStatus.SortMaster.SortNo,
                    EndsInch1 = loomStatus.SortMaster.EndsInch1,
                    PicksInch1 = loomStatus.SortMaster.PicksInch1,
                    Weave = loomStatus.SortMaster.Weave,
                    HsnCode = loomStatus.SortMaster.HsnCode
                } : null
            };

            return Ok(result);
        }

        // POST: api/loomstatus
        [HttpPost]
        public async Task<ActionResult<LoomStatus>> PostLoomStatus(CreateUpdateLoomStatusDto dto)
        {
            // Check if record already exists for this date, shift and loom
            var existing = await _context.LoomStatus
                .FirstOrDefaultAsync(ls => ls.ProductionDate == dto.ProductionDate && ls.Shift == dto.Shift && ls.LoomNo == dto.LoomNo);

            if (existing != null)
            {
                return BadRequest(new { message = $"Record already exists for Loom {dto.LoomNo} on {dto.ProductionDate:yyyy-MM-dd} shift {dto.Shift}" });
            }

            // Auto-populate EPI/PPI from SortMaster if not provided
            if ((!dto.EPI.HasValue || !dto.PPI.HasValue) && !string.IsNullOrWhiteSpace(dto.SortNo))
            {
                var sortMaster = await _context.SortMaster
                    .FirstOrDefaultAsync(sm => sm.SortNo == dto.SortNo);

                if (sortMaster != null)
                {
                    dto.EPI = dto.EPI ?? sortMaster.EndsInch1;
                    dto.PPI = dto.PPI ?? sortMaster.PicksInch1;
                }
            }

            var loomStatus = new LoomStatus
            {
                ProductionDate = dto.ProductionDate,
                Shift = dto.Shift,
                LoomNo = dto.LoomNo,
                SortNo = dto.SortNo,
                EPI = dto.EPI,
                PPI = dto.PPI,
                Description = dto.Description,
                CreatedAt = DateTime.UtcNow
            };

            _context.LoomStatus.Add(loomStatus);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Create", $"Created LoomStatus: LoomNo={loomStatus.LoomNo}, Date={loomStatus.ProductionDate:yyyy-MM-dd}");

            return CreatedAtAction("GetLoomStatus", new { id = loomStatus.LoomStatusId }, loomStatus);
        }

        // PUT: api/loomstatus/5
        [HttpPut("{id}")]
        public async Task<IActionResult> PutLoomStatus(int id, CreateUpdateLoomStatusDto dto)
        {
            var loomStatus = await _context.LoomStatus.FindAsync(id);
            if (loomStatus == null)
            {
                return NotFound();
            }

            // Check for duplicate if changing date, shift or loom
            var duplicate = await _context.LoomStatus
                .FirstOrDefaultAsync(ls => 
                    ls.ProductionDate == dto.ProductionDate && 
                    ls.Shift == dto.Shift &&
                    ls.LoomNo == dto.LoomNo && 
                    ls.LoomStatusId != id);

            if (duplicate != null)
            {
                return BadRequest(new { message = $"Duplicate record exists for Loom {dto.LoomNo} on {dto.ProductionDate:yyyy-MM-dd} shift {dto.Shift}" });
            }

            // Auto-populate EPI/PPI from SortMaster if not provided
            if ((!dto.EPI.HasValue || !dto.PPI.HasValue) && !string.IsNullOrWhiteSpace(dto.SortNo))
            {
                var sortMaster = await _context.SortMaster
                    .FirstOrDefaultAsync(sm => sm.SortNo == dto.SortNo);

                if (sortMaster != null)
                {
                    dto.EPI = dto.EPI ?? sortMaster.EndsInch1;
                    dto.PPI = dto.PPI ?? sortMaster.PicksInch1;
                }
            }

            loomStatus.ProductionDate = dto.ProductionDate;
            loomStatus.Shift = dto.Shift;
            loomStatus.LoomNo = dto.LoomNo;
            loomStatus.SortNo = dto.SortNo;
            loomStatus.EPI = dto.EPI;
            loomStatus.PPI = dto.PPI;
            loomStatus.Description = dto.Description;
            loomStatus.UpdatedAt = DateTime.UtcNow;

            try
            {
                await _context.SaveChangesAsync();
                await _audit.LogAsync("Edit", $"Updated LoomStatus ID={id}");
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!LoomStatusExists(id))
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

        // DELETE: api/loomstatus/5
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteLoomStatus(int id)
        {
            var loomStatus = await _context.LoomStatus.FindAsync(id);
            if (loomStatus == null)
            {
                return NotFound();
            }

            _context.LoomStatus.Remove(loomStatus);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Delete", $"Deleted LoomStatus ID={id}, LoomNo={loomStatus.LoomNo}");

            return NoContent();
        }

        // POST: api/loomstatus/bulk
        [HttpPost("bulk")]
        public async Task<ActionResult> PostBulkLoomStatuses([FromBody] List<CreateUpdateLoomStatusDto> dtos)
        {
            if (dtos == null || !dtos.Any())
            {
                return BadRequest(new { message = "No data provided" });
            }

            var addedCount = 0;
            var updatedCount = 0;

            foreach (var dto in dtos)
            {
                // Validate
                if (string.IsNullOrWhiteSpace(dto.SortNo))
                {
                    continue;
                }

                // Check if exists (by date, shift and loom)
                var existing = await _context.LoomStatus
                    .FirstOrDefaultAsync(ls => 
                        ls.ProductionDate == dto.ProductionDate && 
                        ls.Shift == dto.Shift &&
                        ls.LoomNo == dto.LoomNo);

                if (existing != null)
                {
                    // Update
                    existing.Shift = dto.Shift;
                    existing.SortNo = dto.SortNo;
                    existing.EPI = dto.EPI ?? existing.EPI;
                    existing.PPI = dto.PPI ?? existing.PPI;
                    existing.Description = dto.Description ?? existing.Description;
                    existing.UpdatedAt = DateTime.UtcNow;
                    updatedCount++;
                }
                else
                {
                    // Auto-populate EPI/PPI from SortMaster
                    if ((!dto.EPI.HasValue || !dto.PPI.HasValue))
                    {
                        var sortMaster = await _context.SortMaster
                            .FirstOrDefaultAsync(sm => sm.SortNo == dto.SortNo);

                        if (sortMaster != null)
                        {
                            dto.EPI = dto.EPI ?? sortMaster.EndsInch1;
                            dto.PPI = dto.PPI ?? sortMaster.PicksInch1;
                        }
                    }

                    // Add new
                    var loomStatus = new LoomStatus
                    {
                        ProductionDate = dto.ProductionDate,
                        Shift = dto.Shift,
                        LoomNo = dto.LoomNo,
                        SortNo = dto.SortNo,
                        EPI = dto.EPI,
                        PPI = dto.PPI,
                        Description = dto.Description,
                        CreatedAt = DateTime.UtcNow
                    };
                    _context.LoomStatus.Add(loomStatus);
                    addedCount++;
                }
            }

            await _context.SaveChangesAsync();
            await _audit.LogAsync("Import", $"Bulk import: Added {addedCount}, Updated {updatedCount} loom statuses");

            return Ok(new
            {
                addedCount,
                updatedCount,
                message = $"Successfully processed {dtos.Count} records. (Added: {addedCount}, Updated: {updatedCount})"
            });
        }

        // POST: api/loomstatus/sync-from-sortmaster
        [HttpPost("sync-from-sortmaster")]
        public async Task<ActionResult> SyncFromSortMaster()
        {
            var loomStatuses = await _context.LoomStatus.ToListAsync();
            var sortMasterMap = await _context.SortMaster.ToDictionaryAsync(sm => sm.SortNo, sm => sm);

            int updatedCount = 0;

            foreach (var loomStatus in loomStatuses)
            {
                if (sortMasterMap.TryGetValue(loomStatus.SortNo, out var sortMaster))
                {
                    var changed = false;

                    if (loomStatus.EPI != sortMaster.EndsInch1)
                    {
                        loomStatus.EPI = sortMaster.EndsInch1;
                        changed = true;
                    }

                    if (loomStatus.PPI != sortMaster.PicksInch1)
                    {
                        loomStatus.PPI = sortMaster.PicksInch1;
                        changed = true;
                    }

                    if (changed)
                    {
                        loomStatus.UpdatedAt = DateTime.UtcNow;
                        updatedCount++;
                    }
                }
            }

            if (updatedCount > 0)
            {
                await _context.SaveChangesAsync();
                await _audit.LogAsync("Sync", $"Synced EPI/PPI from SortMaster: {updatedCount} records updated");
            }

            return Ok(new
            {
                updatedCount,
                message = $"Successfully synced {updatedCount} records from Sort Master"
            });
        }

        // POST: api/loomstatus/sync-from-external-api
        /// <summary>
        /// Sync LoomStatus data from external API (http://localhost:7089/api/Report/GetLoomStatusByShift)
        /// Fetches data by date and shift, stores it in LoomStatus table
        /// </summary>
        [HttpPost("sync-from-external-api")]
        public async Task<ActionResult> SyncFromExternalApi([FromQuery] DateOnly? date = null, [FromQuery] string shift = "A")
        {
            var stopwatch = System.Diagnostics.Stopwatch.StartNew();
            Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Starting external LoomStatus sync for date={date?.ToString() ?? "today"}, shift={shift}...");

            try
            {
                // Use fallback HttpClient approach
                var client = _httpClientFactory.CreateClient();
                client.BaseAddress = new Uri("http://localhost:7089");
                
                // Build query string with date and shift
                var queryString = $"?date={date?.ToString("yyyy-MM-dd") ?? DateTime.UtcNow.Date.ToString("yyyy-MM-dd")}&shift={shift}";
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Fetching from external API: /api/Report/GetLoomStatusByShift{queryString}");
                
                HttpResponseMessage response;
                
                try
                {
                    response = await client.GetAsync($"/api/Report/GetLoomStatusByShift{queryString}");
                }
                catch (HttpRequestException httpEx)
                {
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Connection failed: {httpEx.Message}");
                    
                    return StatusCode(503, new { 
                        message = "External API service is unavailable",
                        error = "Connection failed",
                        details = $"Cannot connect to external API at http://localhost:7089. Please ensure the external backend is running.",
                        exceptionMessage = httpEx.Message
                    });
                }
                
                if (!response.IsSuccessStatusCode)
                {
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Failed with status code: {response.StatusCode}");
                    return StatusCode(500, new { 
                        message = "Failed to fetch data from external API",
                        statusCode = (int)response.StatusCode,
                        reason = response.ReasonPhrase
                    });
                }
                
                // Deserialize using new DTO with shift support
                var externalData = await response.Content.ReadFromJsonAsync<List<ExternalLoomStatusWithShiftDto>>();
                
                if (externalData == null || !externalData.Any())
                {
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] No data received from external API");
                    return Ok(new { 
                        message = "No data received from external API",
                        addedCount = 0,
                        updatedCount = 0
                    });
                }
                
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Received {externalData.Count} records from external API");
                
                // Load all SortMasters once for efficient lookup
                var sortMasterMap = await _context.SortMaster
                    .ToDictionaryAsync(sm => sm.SortNo, sm => sm, StringComparer.OrdinalIgnoreCase);
                
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Loaded {sortMasterMap.Count} SortMasters from database");
                
                // Parse production date from filter or use today
                var productionDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow.Date);
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Production Date: {productionDate:yyyy-MM-dd}");
                
                int addedCount = 0;
                int updatedCount = 0;
                int skippedCount = 0;
                var sortsToAdd = new List<LoomStatus>();
                var sortsToUpdate = new List<LoomStatus>();
                
                // Get existing loom statuses for this date and shift
                var existingStatuses = await _context.LoomStatus
                    .Where(ls => ls.ProductionDate == productionDate && ls.Shift == shift)
                    .ToListAsync();
                
                var existingMap = existingStatuses.ToDictionary(ls => ls.LoomNo, ls => ls);
                
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Found {existingStatuses.Count} existing records for {productionDate:yyyy-MM-dd} shift {shift}");
                
                // Check if external API returned no data
                if (externalData == null || !externalData.Any())
                {
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] No data from external API, but clearing existing records if any");
                    
                    // If tables were empty or no data from API, remove any existing records for this date/shift
                    if (existingStatuses.Any())
                    {
                        _context.LoomStatus.RemoveRange(existingStatuses);
                        await _context.SaveChangesAsync();
                        Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Removed {existingStatuses.Count} stale records");
                    }
                    
                    return Ok(new { 
                        message = "No data available from external API",
                        addedCount = 0,
                        updatedCount = 0,
                        skippedCount = 0,
                        clearedCount = existingStatuses.Count
                    });
                }
                
                // Process each record from external API
                foreach (var externalRecord in externalData)
                {
                    try
                    {
                        // allLooms is already an array of strings
                        var loomNos = ParseLoomNumbersFromArray(externalRecord.AllLooms);
                        
                        foreach (var loomNo in loomNos)
                        {
                            // Find matching SortMaster
                            if (!sortMasterMap.TryGetValue(externalRecord.SortNo, out var sortMaster))
                            {
                                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Warning: SortMaster not found for SortNo={externalRecord.SortNo}, skipping");
                                skippedCount++;
                                continue;
                            }
                            
                            // Check if record already exists for this date and loom
                            if (existingMap.TryGetValue(loomNo, out var existing))
                            {
                                // Update existing record
                                var changed = false;
                                
                                if (existing.SortNo != externalRecord.SortNo)
                                {
                                    existing.SortNo = externalRecord.SortNo;
                                    changed = true;
                                }
                                
                                // Update EPI/PPI from external API (or SortMaster as fallback)
                                var epiValue = externalRecord.Epi ?? sortMaster.EndsInch1;
                                var ppiValue = externalRecord.Ppi ?? sortMaster.PicksInch1;
                                
                                if (existing.EPI != epiValue)
                                {
                                    existing.EPI = epiValue;
                                    changed = true;
                                }
                                
                                if (existing.PPI != ppiValue)
                                {
                                    existing.PPI = ppiValue;
                                    changed = true;
                                }
                                
                                // Use Description from external API
                                var description = externalRecord.Description ?? string.Empty;
                                if (existing.Description != description)
                                {
                                    existing.Description = description;
                                    changed = true;
                                }
                                
                                if (changed)
                                {
                                    existing.UpdatedAt = DateTime.UtcNow;
                                    sortsToUpdate.Add(existing);
                                    updatedCount++;
                                    
                                    if (updatedCount <= 5)
                                    {
                                        Console.WriteLine($"  [{updatedCount}] Updated: LoomNo={loomNo}, SortNo={externalRecord.SortNo}");
                                    }
                                }
                                else
                                {
                                    // Record exists but no changes needed - count as skipped
                                    skippedCount++;
                                    if (skippedCount <= 3)
                                    {
                                        Console.WriteLine($"  [Skipped] Already up-to-date: LoomNo={loomNo}, SortNo={externalRecord.SortNo}");
                                    }
                                }
                            }
                            else
                            {
                                // Create new record
                                var newLoomStatus = new LoomStatus
                                {
                                    ProductionDate = productionDate,
                                    Shift = shift,
                                    LoomNo = loomNo,
                                    SortNo = externalRecord.SortNo,
                                    EPI = externalRecord.Epi ?? sortMaster.EndsInch1,
                                    PPI = externalRecord.Ppi ?? sortMaster.PicksInch1,
                                    Description = externalRecord.Description ?? string.Empty,
                                    CreatedAt = DateTime.UtcNow
                                };
                                
                                sortsToAdd.Add(newLoomStatus);
                                addedCount++;
                                
                                if (addedCount <= 5)
                                {
                                    Console.WriteLine($"  [{addedCount}] Added: LoomNo={loomNo}, SortNo={externalRecord.SortNo}, Shift={shift}");
                                }
                            }
                        }
                    }
                    catch (Exception ex)
                    {
                        Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Error processing record: {ex.Message}");
                        skippedCount++;
                    }
                }
                
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Processed: {addedCount} to add, {updatedCount} to update, {skippedCount} skipped");
                
                // Remove records that exist in database but not in external API (stale data)
                var externalLoomNos = new HashSet<int>();
                foreach (var externalRecord in externalData)
                {
                    var loomNos = ParseLoomNumbersFromArray(externalRecord.AllLooms);
                    foreach (var loomNo in loomNos)
                    {
                        externalLoomNos.Add(loomNo);
                    }
                }
                
                var staleRecords = existingStatuses.Where(ls => !externalLoomNos.Contains(ls.LoomNo)).ToList();
                if (staleRecords.Any())
                {
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Removing {staleRecords.Count} stale records not in external API");
                    _context.LoomStatus.RemoveRange(staleRecords);
                }
                
                // Batch add all new records
                if (sortsToAdd.Any())
                {
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Adding {sortsToAdd.Count} new records...");
                    _context.LoomStatus.AddRange(sortsToAdd);
                }
                
                // Mark all updates
                if (sortsToUpdate.Any())
                {
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Updating {sortsToUpdate.Count} existing records...");
                    _context.UpdateRange(sortsToUpdate);
                }
                
                // Single save operation
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Saving changes to database...");
                await _context.SaveChangesAsync();
                
                stopwatch.Stop();
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] ✓ External sync completed in {stopwatch.ElapsedMilliseconds}ms: {addedCount} added, {updatedCount} updated, {skippedCount} skipped");
                
                await _audit.LogAsync("ExternalSync", $"Synced LoomStatus from external API in {stopwatch.ElapsedMilliseconds}ms: {addedCount} added, {updatedCount} updated, {skippedCount} skipped");
                
                // Build appropriate message based on what happened
                var messageParts = new List<string>();
                
                if (addedCount > 0)
                    messageParts.Add($"{addedCount} added");
                
                if (updatedCount > 0)
                    messageParts.Add($"{updatedCount} updated");
                
                if (skippedCount > 0)
                    messageParts.Add($"{skippedCount} already up-to-date");
                
                var resultMessage = messageParts.Any() 
                    ? $"Successfully synced {string.Join(", ", messageParts)} for shift {shift}"
                    : $"No changes needed - all records already up-to-date for shift {shift}";
                
                return Ok(new { 
                    message = resultMessage,
                    addedCount,
                    updatedCount,
                    skippedCount,
                    totalProcessed = addedCount + updatedCount + skippedCount,
                    executionTimeMs = stopwatch.ElapsedMilliseconds
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Error syncing from external API: {ex.Message}");
                Console.WriteLine($"Stack trace: {ex.StackTrace}");
                return StatusCode(500, new { 
                    message = "Internal server error while syncing from external API",
                    error = ex.Message,
                    stackTrace = ex.StackTrace
                });
            }
        }

        /// <summary>
        /// Parse loom numbers from an array of strings
        /// </summary>
        private List<int> ParseLoomNumbersFromArray(List<string> allLoomsArray)
        {
            var loomNos = new List<int>();
            
            if (allLoomsArray == null || !allLoomsArray.Any())
                return loomNos;
            
            foreach (var loomStr in allLoomsArray)
            {
                if (int.TryParse(loomStr.Trim(), out var loomNo))
                {
                    loomNos.Add(loomNo);
                }
            }
            
            return loomNos;
        }

        /// <summary>
        /// Parse loom numbers from a comma-separated string (legacy support)
        /// </summary>
        private List<int> ParseLoomNumbers(string allLooms)
        {
            var loomNos = new List<int>();
            
            if (string.IsNullOrWhiteSpace(allLooms))
                return loomNos;
            
            // Split by comma and parse each number
            var parts = allLooms.Split(new[] { ',', ';', '|' }, StringSplitOptions.RemoveEmptyEntries);
            
            foreach (var part in parts)
            {
                if (int.TryParse(part.Trim(), out var loomNo))
                {
                    loomNos.Add(loomNo);
                }
            }
            
            return loomNos;
        }

        private bool LoomStatusExists(int id)
        {
            return _context.LoomStatus.Any(e => e.LoomStatusId == id);
        }
    }

    // DTO for external API response with shift support
    public class ExternalLoomStatusWithShiftDto
    {
        public DateTime Date { get; set; }
        public string Shift { get; set; } = string.Empty;
        public string SortNo { get; set; } = string.Empty;
        public List<string> AllLooms { get; set; } = new();
        public int Total { get; set; }
        public decimal? Epi { get; set; }
        public decimal? Ppi { get; set; }
        public string Description { get; set; } = string.Empty;
    }
}
