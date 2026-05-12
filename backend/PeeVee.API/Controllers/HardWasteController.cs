using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.DTOs;
using PeeVee.API.Models.Domain;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Microsoft.AspNetCore.Authorization.Authorize]
    public class HardWasteController : ControllerBase
    {
        private readonly AppDbContext _context;

        public HardWasteController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> GetHardWasteReport([FromQuery] DateTime? startDate, [FromQuery] DateTime? endDate)
        {
            var end = endDate ?? DateTime.UtcNow;
            var start = startDate ?? end.AddDays(-30);

            // Ensure start and end are at beginning/end of day for full range
            // Force UTC Kind to match the stored data and avoid timezone shifts during query
            var startRange = DateTime.SpecifyKind(start.Date, DateTimeKind.Utc);
            var endRange = DateTime.SpecifyKind(end.Date.AddHours(23).AddMinutes(59).AddSeconds(59), DateTimeKind.Utc);

            // Fetch records for the selected range
            var records = await _context.HardWasteEntries
                .Where(r => r.Date >= startRange && r.Date <= endRange)
                .OrderBy(r => r.Date)
                .ToListAsync();

            // Also fetch MTD records (from 1st of the month of endDate)
            var mtdStart = DateTime.SpecifyKind(new DateTime(end.Year, end.Month, 1), DateTimeKind.Utc);
            var mtdRecords = await _context.HardWasteEntries
                .Where(r => r.Date >= mtdStart && r.Date <= endRange)
                .ToListAsync();

            if (!records.Any())
            {
                return Ok(new HardWasteReportDto { Message = "No records found for the selected period." });
            }

            var dto = new HardWasteReportDto();
            
            // 1. Group by Date to build DailyRows
            var dailyGroups = records.GroupBy(r => r.Date.Date).OrderBy(g => g.Key);
            foreach (var group in dailyGroups)
            {
                var row = new HardWasteDailyRowDto
                {
                    Date = group.Key.ToString("yyyy-MM-dd"),
                    UnitWeights = group.GroupBy(r => r.UnitName).ToDictionary(g => g.Key, g => g.Sum(r => r.Weight)),
                    LoomTotal = group.Where(r => r.Category == "Loom").Sum(r => r.Weight),
                    LeasingTotal = group.Where(r => r.Category == "Leasing").Sum(r => r.Weight),
                    DrawingTotal = group.Where(r => r.Category == "Drawing").Sum(r => r.Weight),
                    PlasticWaste = group.Where(r => r.Category == "Plastic").Sum(r => r.Weight)
                };
                row.LDTotal = row.LeasingTotal + row.DrawingTotal;
                row.GrandTotal = row.LoomTotal + row.LDTotal;
                
                dto.DailyData.Add(row);
            }

            // 2. Totals & Summaries
            decimal grandTotal = records.Where(r => r.Category != "Plastic").Sum(r => r.Weight);
            dto.GrandTotal = grandTotal;
            dto.MtdTotal = mtdRecords.Where(r => r.Category != "Plastic").Sum(r => r.Weight);
            
            // Average daily based on distinct days in the selected range
            var daysCount = (endRange - startRange).Days + 1;
            dto.AvgDaily = daysCount > 0 ? grandTotal / daysCount : 0;

            // Category Summaries
            var categoryGroups = records.GroupBy(r => r.Category);
            foreach (var catGroup in categoryGroups)
            {
                var catTotal = catGroup.Sum(r => r.Weight);
                dto.CategorySummaries.Add(new HardWasteCategorySummaryDto
                {
                    Category = catGroup.Key,
                    TotalWeight = catTotal,
                    Percentage = grandTotal > 0 ? (catTotal / grandTotal) * 100 : 0
                });
            }

            // 3. Unit Summaries
            var unitGroups = records.GroupBy(r => new { r.UnitName, r.Category });
            foreach (var unitGroup in unitGroups)
            {
                var mtdWeight = mtdRecords
                    .Where(r => r.UnitName == unitGroup.Key.UnitName)
                    .Sum(r => r.Weight);

                dto.UnitSummaries.Add(new HardWasteUnitSummaryDto
                {
                    UnitName = unitGroup.Key.UnitName,
                    Category = unitGroup.Key.Category,
                    TotalWeight = unitGroup.Sum(r => r.Weight),
                    MtdWeight = mtdWeight
                });
            }

            return Ok(dto);
        }

        [HttpPost("bulk")]
        public async Task<IActionResult> BulkUpload([FromBody] List<HardWasteUploadDto> entries)
        {
            if (entries == null || !entries.Any()) return BadRequest("No data provided");

            try
            {
                var entities = entries.Select(e => new HardWasteEntry
                {
                    // Force UTC Kind to prevent EF ValueConverter from shifting the date based on local timezone
                    Date = DateTime.SpecifyKind(e.Date.Date, DateTimeKind.Utc),
                    Category = e.Category,
                    UnitName = e.UnitName,
                    Weight = e.Weight
                }).ToList();

                // To handle re-uploads, we might want to clear existing data for these dates/units
                // But typically we clear the whole day or month. 
                // For simplicity, let's just clear the dates present in the upload.
                var distinctDates = entities.Select(e => e.Date).Distinct().ToList();
                var existing = await _context.HardWasteEntries
                    .Where(r => distinctDates.Contains(r.Date))
                    .ToListAsync();
                
                if (existing.Any())
                {
                    _context.HardWasteEntries.RemoveRange(existing);
                }

                await _context.HardWasteEntries.AddRangeAsync(entities);
                await _context.SaveChangesAsync();

                return Ok(new { Message = $"Successfully imported {entities.Count} records across {distinctDates.Count} dates." });
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        [HttpDelete("sheet")]
        public async Task<IActionResult> DeleteSheet([FromQuery] DateTime date)
        {
            var targetDate = DateTime.SpecifyKind(date.Date, DateTimeKind.Utc);
            var records = await _context.HardWasteEntries.Where(r => r.Date == targetDate).ToListAsync();
            
            if (!records.Any()) return NotFound("No records found for the specified date.");

            _context.HardWasteEntries.RemoveRange(records);
            await _context.SaveChangesAsync();

            return Ok(new { Message = $"Deleted {records.Count} records for {targetDate:yyyy-MM-dd}." });
        }
    }

    public class HardWasteUploadDto
    {
        public DateTime Date { get; set; }
        public string Category { get; set; } = string.Empty;
        public string UnitName { get; set; } = string.Empty;
        public decimal Weight { get; set; }
    }
}
