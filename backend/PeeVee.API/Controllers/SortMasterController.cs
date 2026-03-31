using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using PeeVee.API.Services;
using System.Net.Http;
using System.Text.Json.Serialization;

namespace PeeVee.API.Controllers
{
    // DTO to match external API format (camelCase with string values for decimals)
    public class ExternalSortMasterDto
    {
        [JsonPropertyName("id")]
        public int Id { get; set; }
        
        [JsonPropertyName("sort_no")]
        public string SortNo { get; set; } = string.Empty;
        
        [JsonPropertyName("warp_count_1")]
        public string? WarpCount1 { get; set; }
        
        [JsonPropertyName("warp_yarn_type_1")]
        public string? WarpYarnType1 { get; set; }
        
        [JsonPropertyName("warp_material_1")]
        public string? WarpMaterial1 { get; set; }
        
        [JsonPropertyName("warp_blend_per_1")]
        public string? WarpBlendPer1 { get; set; }
        
        [JsonPropertyName("warp_count_2")]
        public string? WarpCount2 { get; set; }
        
        [JsonPropertyName("warp_yarn_type_2")]
        public string? WarpYarnType2 { get; set; }
        
        [JsonPropertyName("warp_material_2")]
        public string? WarpMaterial2 { get; set; }
        
        [JsonPropertyName("warp_blend_per_2")]
        public string? WarpBlendPer2 { get; set; }
        
        [JsonPropertyName("weft_count_1")]
        public string? WeftCount1 { get; set; }
        
        [JsonPropertyName("weft_yarn_type_1")]
        public string? WeftYarnType1 { get; set; }
        
        [JsonPropertyName("weft_material_1")]
        public string? WeftMaterial1 { get; set; }
        
        [JsonPropertyName("weft_blend_per_1")]
        public string? WeftBlendPer1 { get; set; }
        
        [JsonPropertyName("weft_count_2")]
        public string? WeftCount2 { get; set; }
        
        [JsonPropertyName("weft_yarn_type_2")]
        public string? WeftYarnType2 { get; set; }
        
        [JsonPropertyName("weft_material_2")]
        public string? WeftMaterial2 { get; set; }
        
        [JsonPropertyName("weft_blend_per_2")]
        public string? WeftBlendPer2 { get; set; }
        
        [JsonPropertyName("weft_count_3")]
        public string? WeftCount3 { get; set; }
        
        [JsonPropertyName("weft_yarn_type_3")]
        public string? WeftYarnType3 { get; set; }
        
        [JsonPropertyName("weft_material_3")]
        public string? WeftMaterial3 { get; set; }
        
        [JsonPropertyName("weft_blend_per_3")]
        public string? WeftBlendPer3 { get; set; }
        
        [JsonPropertyName("ends_inch_1")]
        public string? EndsInch1 { get; set; }
        
        [JsonPropertyName("ends_inch_2")]
        public string? EndsInch2 { get; set; }
        
        [JsonPropertyName("reedcount")]
        public string? ReedCount { get; set; }
        
        [JsonPropertyName("noofends_dent")]
        public string? NoOfEndsDent { get; set; }
        
        [JsonPropertyName("picks_inch_1")]
        public string? PicksInch1 { get; set; }
        
        [JsonPropertyName("picks_inch_2")]
        public string? PicksInch2 { get; set; }
        
        [JsonPropertyName("picks_inch_3")]
        public string? PicksInch3 { get; set; }
        
        [JsonPropertyName("reed_space")]
        public string? ReedSpace { get; set; }
        
        [JsonPropertyName("weave")]
        public string? Weave { get; set; }
        
        [JsonPropertyName("direction")]
        public string? Direction { get; set; }
        
        [JsonPropertyName("unsizedglm")]
        public string? UnsizedGlm { get; set; }
        
        [JsonPropertyName("unsizedgsm")]
        public string? UnsizedGsm { get; set; }
        
        [JsonPropertyName("hsncode")]
        public string? HsnCode { get; set; }
        
        [JsonPropertyName("remarks")]
        public string? Remarks { get; set; }
        
        // Helper method to convert DTO to SortMaster model
        public SortMaster ToSortMaster()
        {
            return new SortMaster
            {
                SortId = 0, // Will be set by database for new records
                SortNo = this.SortNo,
                WarpCount1 = this.WarpCount1,
                WarpYarnType1 = this.WarpYarnType1,
                WarpMaterial1 = this.WarpMaterial1,
                WarpBlendPer1 = this.WarpBlendPer1,
                WarpCount2 = this.WarpCount2,
                WarpYarnType2 = this.WarpYarnType2,
                WarpMaterial2 = this.WarpMaterial2,
                WarpBlendPer2 = this.WarpBlendPer2,
                WeftCount1 = this.WeftCount1,
                WeftYarnType1 = this.WeftYarnType1,
                WeftMaterial1 = this.WeftMaterial1,
                WeftBlendPer1 = this.WeftBlendPer1,
                WeftCount2 = this.WeftCount2,
                WeftYarnType2 = this.WeftYarnType2,
                WeftMaterial2 = this.WeftMaterial2,
                WeftBlendPer2 = this.WeftBlendPer2,
                WeftCount3 = this.WeftCount3,
                WeftYarnType3 = this.WeftYarnType3,
                WeftMaterial3 = this.WeftMaterial3,
                WeftBlendPer3 = this.WeftBlendPer3,
                EndsInch1 = ParseDecimal(this.EndsInch1),
                EndsInch2 = ParseDecimal(this.EndsInch2),
                ReedCount = this.ReedCount,
                NoOfEndsDent = this.NoOfEndsDent,
                PicksInch1 = ParseDecimal(this.PicksInch1),
                PicksInch2 = ParseDecimal(this.PicksInch2),
                PicksInch3 = ParseDecimal(this.PicksInch3),
                ReedSpace = this.ReedSpace,
                Weave = this.Weave,
                Direction = this.Direction,
                UnsizedGlm = ParseDecimal(this.UnsizedGlm),
                UnsizedGsm = ParseDecimal(this.UnsizedGsm),
                HsnCode = this.HsnCode,
                Remarks = this.Remarks
            };
        }
        
        private static decimal? ParseDecimal(string? value)
        {
            if (string.IsNullOrWhiteSpace(value) || value == "-" || value == "null")
                return null;
            
            if (decimal.TryParse(value, out var result))
                return result;
            
            return null;
        }
    }

    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    [PeeVee.API.Attributes.PagePermission("Sort Master")]
    public class SortMasterController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IAuditService _audit;
        private readonly IHttpClientFactory _httpClientFactory;

        public SortMasterController(AppDbContext context, IAuditService audit, IHttpClientFactory httpClientFactory)
        {
            _context = context;
            _audit = audit;
            _httpClientFactory = httpClientFactory;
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
            var stopwatch = System.Diagnostics.Stopwatch.StartNew();
            Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Starting Sort Master sync...");
            
            try
            {
                // Use the pre-configured HttpClient (configured for HTTP in Program.cs)
                var client = _httpClientFactory.CreateClient("ExternalApi");
                
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Fetching from external API...");
                
                HttpResponseMessage response;
                try
                {
                    response = await client.GetAsync("/api/Report/GetAllSortMasters");
                }
                catch (HttpRequestException httpEx)
                {
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] HTTPS connection failed: {httpEx.Message}");
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Trying fallback to HTTP...");
                    
                    // Try fallback to HTTP if HTTPS fails
                    var fallbackClient = _httpClientFactory.CreateClient();
                    fallbackClient.BaseAddress = new Uri("http://localhost:7089");
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Attempting fallback URL: http://localhost:7089/api/Report/GetAllSortMasters");
                    
                    try
                    {
                        response = await fallbackClient.GetAsync("/api/Report/GetAllSortMasters");
                    }
                    catch (HttpRequestException fallbackEx)
                    {
                        Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Fallback also failed: {fallbackEx.Message}");
                        Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] ERROR: External API is not accessible at either HTTP or HTTPS on port 7089");
                        
                        return StatusCode(503, new { 
                            message = "External API service is unavailable",
                            error = "Connection failed",
                            details = $"Cannot connect to external API. Please ensure the external backend is running on port 7089.",
                            exceptionMessage = fallbackEx.Message
                        });
                    }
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
                
                var externalSortsJson = await response.Content.ReadAsStringAsync();
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Received {externalSortsJson.Length / 1024}KB data from external API");
                
                // Deserialize to DTO first (matches external API format with camelCase and string values)
                var externalDtos = System.Text.Json.JsonSerializer.Deserialize<List<ExternalSortMasterDto>>(externalSortsJson);
                
                if (externalDtos == null || !externalDtos.Any())
                {
                    return Ok(new { message = "No data received from external API" });
                }
                
                // Convert DTOs to SortMaster models efficiently
                var externalSorts = new List<SortMaster>(externalDtos.Count);
                foreach (var dto in externalDtos)
                {
                    externalSorts.Add(dto.ToSortMaster());
                }
                
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Deserialized {externalSorts.Count} sorts");
                
                // Check for duplicates in external data - OPTIMIZED with single pass
                var sortNoCounts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
                foreach (var sort in externalSorts)
                {
                    if (!string.IsNullOrWhiteSpace(sort.SortNo))
                    {
                        if (sortNoCounts.TryGetValue(sort.SortNo, out var count))
                        {
                            sortNoCounts[sort.SortNo] = count + 1;
                        }
                        else
                        {
                            sortNoCounts[sort.SortNo] = 1;
                        }
                    }
                }
                
                var duplicateSortNos = sortNoCounts.Where(kvp => kvp.Value > 1).Select(kvp => kvp.Key).ToList();
                
                if (duplicateSortNos.Any())
                {
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] WARNING: Found {duplicateSortNos.Count} duplicate SortNos in source data");
                    if (duplicateSortNos.Count <= 10)
                    {
                        foreach (var sortNo in duplicateSortNos)
                        {
                            Console.WriteLine($"  - SortNo '{sortNo}' appears {sortNoCounts[sortNo]} times");
                        }
                    }
                    else
                    {
                        foreach (var sortNo in duplicateSortNos.Take(10))
                        {
                            Console.WriteLine($"  - SortNo '{sortNo}' appears {sortNoCounts[sortNo]} times");
                        }
                        Console.WriteLine($"  ... and {duplicateSortNos.Count - 10} more");
                    }
                }
                
                // Get all existing sorts from database ONCE
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Loading existing sorts from database...");
                var existingSorts = await _context.SortMaster.AsNoTracking().ToListAsync();
                var existingMap = new Dictionary<string, SortMaster>(StringComparer.OrdinalIgnoreCase);
                
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Found {existingSorts.Count} existing sorts in database");
                
                int updatedCount = 0;
                int addedCount = 0;
                var sortsToAdd = new List<SortMaster>();
                var sortsToUpdate = new List<SortMaster>();
                
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Processing {externalSorts.Count} external sorts...");
                
                // Process each external sort - NO database calls in loop
                foreach (var externalSort in externalSorts)
                {
                    if (string.IsNullOrWhiteSpace(externalSort.SortNo)) continue;
                    
                    // Check if we already have this sort in our update/add lists (handle duplicates in source)
                    var existingInUpdateList = sortsToUpdate.FirstOrDefault(s => s.SortNo.Equals(externalSort.SortNo, StringComparison.OrdinalIgnoreCase));
                    if (existingInUpdateList != null)
                    {
                        Console.WriteLine($"  [Skip Duplicate] {externalSort.SortNo} - already in update list");
                        continue;
                    }
                    
                    var existingInAddList = sortsToAdd.FirstOrDefault(s => s.SortNo.Equals(externalSort.SortNo, StringComparison.OrdinalIgnoreCase));
                    if (existingInAddList != null)
                    {
                        Console.WriteLine($"  [Skip Duplicate] {externalSort.SortNo} - already in add list");
                        continue;
                    }
                    
                    // Find in existing database records
                    var existingInDb = existingSorts.FirstOrDefault(s => s.SortNo.Equals(externalSort.SortNo, StringComparison.OrdinalIgnoreCase));
                    
                    if (existingInDb != null)
                    {
                        // Create a NEW instance to track for update (avoid tracking conflicts)
                        var existingToUpdate = new SortMaster
                        {
                            SortId = existingInDb.SortId,
                            SortNo = existingInDb.SortNo
                        };
                        
                        // Check if any values actually changed - OPTIMIZED
                        if (HasChanges(existingInDb, externalSort))
                        {
                            // Copy values to new instance
                            CopyValues(existingToUpdate, externalSort);
                            sortsToUpdate.Add(existingToUpdate);
                            updatedCount++;
                            
                            // Log first few updates for debugging
                            if (updatedCount <= 5)
                            {
                                Console.WriteLine($"  [{updatedCount}] Updated: {externalSort.SortNo}");
                            }
                        }
                    }
                    else
                    {
                        // Add new sort - create fresh instance
                        var newSort = new SortMaster
                        {
                            SortNo = externalSort.SortNo,
                            WarpCount1 = externalSort.WarpCount1,
                            WarpYarnType1 = externalSort.WarpYarnType1,
                            WarpMaterial1 = externalSort.WarpMaterial1,
                            WarpBlendPer1 = externalSort.WarpBlendPer1,
                            WarpCount2 = externalSort.WarpCount2,
                            WarpYarnType2 = externalSort.WarpYarnType2,
                            WarpMaterial2 = externalSort.WarpMaterial2,
                            WarpBlendPer2 = externalSort.WarpBlendPer2,
                            WeftCount1 = externalSort.WeftCount1,
                            WeftYarnType1 = externalSort.WeftYarnType1,
                            WeftMaterial1 = externalSort.WeftMaterial1,
                            WeftBlendPer1 = externalSort.WeftBlendPer1,
                            WeftCount2 = externalSort.WeftCount2,
                            WeftYarnType2 = externalSort.WeftYarnType2,
                            WeftMaterial2 = externalSort.WeftMaterial2,
                            WeftBlendPer2 = externalSort.WeftBlendPer2,
                            WeftCount3 = externalSort.WeftCount3,
                            WeftYarnType3 = externalSort.WeftYarnType3,
                            WeftMaterial3 = externalSort.WeftMaterial3,
                            WeftBlendPer3 = externalSort.WeftBlendPer3,
                            EndsInch1 = externalSort.EndsInch1,
                            EndsInch2 = externalSort.EndsInch2,
                            ReedCount = externalSort.ReedCount,
                            NoOfEndsDent = externalSort.NoOfEndsDent,
                            PicksInch1 = externalSort.PicksInch1,
                            PicksInch2 = externalSort.PicksInch2,
                            PicksInch3 = externalSort.PicksInch3,
                            ReedSpace = externalSort.ReedSpace,
                            Weave = externalSort.Weave,
                            Direction = externalSort.Direction,
                            UnsizedGlm = externalSort.UnsizedGlm,
                            UnsizedGsm = externalSort.UnsizedGsm,
                            HsnCode = externalSort.HsnCode,
                            Remarks = externalSort.Remarks
                        };
                        
                        sortsToAdd.Add(newSort);
                        addedCount++;
                    }
                }
                
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Processed: {addedCount} to add, {updatedCount} to update");
                
                // Batch add all new sorts
                if (sortsToAdd.Any())
                {
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Adding {sortsToAdd.Count} new sorts...");
                    _context.SortMaster.AddRange(sortsToAdd);
                }
                
                // Mark all updates
                if (sortsToUpdate.Any())
                {
                    Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Updating {sortsToUpdate.Count} existing sorts...");
                    _context.UpdateRange(sortsToUpdate);
                }
                
                // Single save operation
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Saving changes to database...");
                await _context.SaveChangesAsync();
                
                stopwatch.Stop();
                Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] ✓ Sync completed in {stopwatch.ElapsedMilliseconds}ms: {addedCount} added, {updatedCount} updated, {duplicateSortNos.Count} duplicates");
                
                await _audit.LogAsync("Refresh", $"Synced Sort Master from external API in {stopwatch.ElapsedMilliseconds}ms: {addedCount} added, {updatedCount} updated, {duplicateSortNos.Count} SortNos had duplicates");
                
                return Ok(new { 
                    message = $"Successfully synced {externalSorts.Count} sorts from external database.",
                    added = addedCount,
                    updated = updatedCount,
                    total = externalSorts.Count,
                    duplicatesInSource = duplicateSortNos.Count,
                    duplicateSortNos = duplicateSortNos,
                    executionTimeMs = stopwatch.ElapsedMilliseconds
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Error refreshing Sort Masters: {ex.Message}");
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }
        
        /// <summary>
        /// Optimized change detection using hash codes
        /// </summary>
        private bool HasChanges(SortMaster existing, SortMaster external)
        {
            return existing.WarpCount1 != external.WarpCount1 ||
                   existing.WarpYarnType1 != external.WarpYarnType1 ||
                   existing.WarpMaterial1 != external.WarpMaterial1 ||
                   existing.WarpBlendPer1 != external.WarpBlendPer1 ||
                   existing.WarpCount2 != external.WarpCount2 ||
                   existing.WarpYarnType2 != external.WarpYarnType2 ||
                   existing.WarpMaterial2 != external.WarpMaterial2 ||
                   existing.WarpBlendPer2 != external.WarpBlendPer2 ||
                   existing.WeftCount1 != external.WeftCount1 ||
                   existing.WeftYarnType1 != external.WeftYarnType1 ||
                   existing.WeftMaterial1 != external.WeftMaterial1 ||
                   existing.WeftBlendPer1 != external.WeftBlendPer1 ||
                   existing.WeftCount2 != external.WeftCount2 ||
                   existing.WeftYarnType2 != external.WeftYarnType2 ||
                   existing.WeftMaterial2 != external.WeftMaterial2 ||
                   existing.WeftBlendPer2 != external.WeftBlendPer2 ||
                   existing.WeftCount3 != external.WeftCount3 ||
                   existing.WeftYarnType3 != external.WeftYarnType3 ||
                   existing.WeftMaterial3 != external.WeftMaterial3 ||
                   existing.WeftBlendPer3 != external.WeftBlendPer3 ||
                   existing.EndsInch1 != external.EndsInch1 ||
                   existing.EndsInch2 != external.EndsInch2 ||
                   existing.ReedCount != external.ReedCount ||
                   existing.NoOfEndsDent != external.NoOfEndsDent ||
                   existing.PicksInch1 != external.PicksInch1 ||
                   existing.PicksInch2 != external.PicksInch2 ||
                   existing.PicksInch3 != external.PicksInch3 ||
                   existing.ReedSpace != external.ReedSpace ||
                   existing.Weave != external.Weave ||
                   existing.Direction != external.Direction ||
                   existing.UnsizedGlm != external.UnsizedGlm ||
                   existing.UnsizedGsm != external.UnsizedGsm ||
                   existing.HsnCode != external.HsnCode ||
                   existing.Remarks != external.Remarks;
        }
        
        /// <summary>
        /// Optimized value copying using direct assignment
        /// </summary>
        private void CopyValues(SortMaster target, SortMaster source)
        {
            target.WarpCount1 = source.WarpCount1;
            target.WarpYarnType1 = source.WarpYarnType1;
            target.WarpMaterial1 = source.WarpMaterial1;
            target.WarpBlendPer1 = source.WarpBlendPer1;
            target.WarpCount2 = source.WarpCount2;
            target.WarpYarnType2 = source.WarpYarnType2;
            target.WarpMaterial2 = source.WarpMaterial2;
            target.WarpBlendPer2 = source.WarpBlendPer2;
            target.WeftCount1 = source.WeftCount1;
            target.WeftYarnType1 = source.WeftYarnType1;
            target.WeftMaterial1 = source.WeftMaterial1;
            target.WeftBlendPer1 = source.WeftBlendPer1;
            target.WeftCount2 = source.WeftCount2;
            target.WeftYarnType2 = source.WeftYarnType2;
            target.WeftMaterial2 = source.WeftMaterial2;
            target.WeftBlendPer2 = source.WeftBlendPer2;
            target.WeftCount3 = source.WeftCount3;
            target.WeftYarnType3 = source.WeftYarnType3;
            target.WeftMaterial3 = source.WeftMaterial3;
            target.WeftBlendPer3 = source.WeftBlendPer3;
            target.EndsInch1 = source.EndsInch1;
            target.EndsInch2 = source.EndsInch2;
            target.ReedCount = source.ReedCount;
            target.NoOfEndsDent = source.NoOfEndsDent;
            target.PicksInch1 = source.PicksInch1;
            target.PicksInch2 = source.PicksInch2;
            target.PicksInch3 = source.PicksInch3;
            target.ReedSpace = source.ReedSpace;
            target.Weave = source.Weave;
            target.Direction = source.Direction;
            target.UnsizedGlm = source.UnsizedGlm;
            target.UnsizedGsm = source.UnsizedGsm;
            target.HsnCode = source.HsnCode;
            target.Remarks = source.Remarks;
        }

        private bool SortMasterExists(int id)
        {
            return _context.SortMaster.Any(e => e.SortId == id);
        }
    }
}
