using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.DTOs;
using PeeVee.API.Models;
using System;
using System.Linq;
using System.Threading.Tasks;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ReportsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ReportsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("averages")]
        public async Task<ActionResult<AverageReportDto>> GetAverageReport(
            [FromQuery] DateTime? date, 
            [FromQuery] string? shift,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
        {
            var query = _context.DailyProduction.AsQueryable();

            // Support both single date and date range filtering
            if (date.HasValue)
            {
                query = query.Where(p => p.ProductionDate.Date == date.Value.Date);
            }
            else if (startDate.HasValue && endDate.HasValue)
            {
                query = query.Where(p => p.ProductionDate.Date >= startDate.Value.Date 
                                      && p.ProductionDate.Date <= endDate.Value.Date);
            }
            else if (startDate.HasValue)
            {
                query = query.Where(p => p.ProductionDate.Date >= startDate.Value.Date);
            }
            else if (endDate.HasValue)
            {
                query = query.Where(p => p.ProductionDate.Date <= endDate.Value.Date);
            }

            if (!string.IsNullOrEmpty(shift))
            {
                query = query.Where(p => p.ShiftName == shift);
            }

            // Group by SortNo to get Loom Counts for the given criteria
            var loomCounts = await query
                .GroupBy(p => p.SortNo)
                .Select(g => new { SortNo = g.Key, LoomCount = g.Count() })
                .ToListAsync();

            if (!loomCounts.Any())
            {
                return new AverageReportDto(); // Return empty if no production data
            }

            var sortNos = loomCounts.Select(l => l.SortNo).Distinct().ToList();
            
            // Fetch SortMaster details for the active sorts
            var sorts = await _context.SortMaster
                .Where(s => sortNos.Contains(s.SortNo))
                .ToListAsync();

            var response = new AverageReportDto();

            int idCounter = 1;
            foreach (var item in loomCounts)
            {
                var sort = sorts.FirstOrDefault(s => s.SortNo == item.SortNo);
                if (sort == null) continue; // Skip if sort details not found? Or show placeholders?

                // Populate Warp Count
                response.WarpCount.Add(new WarpCountDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    Description = sort.Remarks ?? sort.Weave ?? "", // Use Remarks or Weave as description
                    WarpCount = sort.WarpCount1 ?? "Unknown",
                    LoomCount = item.LoomCount
                });

                // Populate Weft Count
                response.WeftCount.Add(new WeftCountDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    Description = sort.Remarks ?? sort.Weave ?? "",
                    WeftCount = sort.WeftCount1 ?? "Unknown",
                    LoomCount = item.LoomCount
                });

                // Populate GLM
                response.Glm.Add(new GlmDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    WarpGlm = 0, // Placeholder as SortMaster doesn't have split
                    WeftGlm = 0, // Placeholder
                    TotalGlm = sort.UnsizedGlm ?? 0,
                    LoomCount = item.LoomCount
                });

                // Populate GSM
                response.Gsm.Add(new GsmDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    WarpGsm = 0, // Placeholder
                    WeftGsm = 0, // Placeholder
                    TotalGsm = sort.UnsizedGsm ?? 0,
                    LoomCount = item.LoomCount
                });

                idCounter++;
            }

            return Ok(response);
        }
    }
}
