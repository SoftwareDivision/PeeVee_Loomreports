using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.DTOs;
using PeeVee.API.Models.Domain;
using System;
using System.Linq;
using System.Threading.Tasks;

namespace PeeVee.API.Controllers
{
    public partial class ReportsController : ControllerBase
    {
        // ─────────────────────────────────────────────
        //  Existing: Average Reports
        // ─────────────────────────────────────────────
        [HttpGet("averages")]
        [PeeVee.API.Attributes.PagePermission("Average Reports")]
        public async Task<ActionResult<AverageReportDto>> GetAverageReport(
            [FromQuery] DateTime? date, 
            [FromQuery] string? shift,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
        {
            var query = _context.DailyProduction.AsQueryable();

            if (date.HasValue)
                query = query.Where(p => p.ProductionDate.Date == date.Value.Date);
            else if (startDate.HasValue && endDate.HasValue)
                query = query.Where(p => p.ProductionDate.Date >= startDate.Value.Date 
                                      && p.ProductionDate.Date <= endDate.Value.Date);
            else if (startDate.HasValue)
                query = query.Where(p => p.ProductionDate.Date >= startDate.Value.Date);
            else if (endDate.HasValue)
                query = query.Where(p => p.ProductionDate.Date <= endDate.Value.Date);

            if (!string.IsNullOrEmpty(shift))
                query = query.Where(p => p.ShiftName == shift);

            var loomCounts = await query
                .GroupBy(p => p.SortNo)
                .Select(g => new { SortNo = g.Key, LoomCount = g.Count() })
                .ToListAsync();

            if (!loomCounts.Any())
                return new AverageReportDto();

            var sortNos = loomCounts.Select(l => l.SortNo).Distinct().ToList();
            var sorts = await _context.SortMaster
                .Where(s => sortNos.Contains(s.SortNo))
                .ToListAsync();

            var response = new AverageReportDto();
            int idCounter = 1;
            foreach (var item in loomCounts)
            {
                var sort = sorts.FirstOrDefault(s => s.SortNo == item.SortNo);
                if (sort == null) continue;

                response.WarpCount.Add(new WarpCountDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    Description = sort.Remarks ?? sort.Weave ?? "",
                    WarpCount = sort.WarpCount1 ?? "Unknown",
                    LoomCount = item.LoomCount
                });

                response.WeftCount.Add(new WeftCountDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    Description = sort.Remarks ?? sort.Weave ?? "",
                    WeftCount = sort.WeftCount1 ?? "Unknown",
                    LoomCount = item.LoomCount
                });

                response.Glm.Add(new GlmDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    WarpGlm = 0,
                    WeftGlm = 0,
                    TotalGlm = sort.UnsizedGlm ?? 0,
                    LoomCount = item.LoomCount
                });

                response.Gsm.Add(new GsmDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    WarpGsm = 0,
                    WeftGsm = 0,
                    TotalGsm = sort.UnsizedGsm ?? 0,
                    LoomCount = item.LoomCount
                });

                idCounter++;
            }

            return Ok(response);
        }

        // ─────────────────────────────────────────────
        //  EXTERNAL REPORT APIS (GLM, GSM, COUNT)
        // ─────────────────────────────────────────────

        public class ExternalReportRequest
        {
            public DateTime FromDate { get; set; }
            public DateTime ToDate { get; set; }
        }

        [HttpPost("GetDataGLM")]
        [PeeVee.API.Attributes.PagePermission("Average Reports")]
        public async Task<ActionResult<object>> GetDataGLM([FromBody] ExternalReportRequest request)
        {
            // Calculate weighted average GLM based on production meters
            var query = _context.DailyProduction.AsQueryable()
                .Where(p => p.ProductionDate.Date >= request.FromDate.Date && 
                            p.ProductionDate.Date <= request.ToDate.Date);

            var productionData = await query
                .Select(p => new { p.SortNo, p.ProductionMeters })
                .ToListAsync();

            if (!productionData.Any())
                return Ok(new { labels = new[] { "Avg Warp GLM", "Avg Weft GLM", "Avg GLM" }, series = new[] { 0.0, 0.0, 0.0 } });

            var sortNos = productionData.Select(p => p.SortNo).Distinct().ToList();
            var sorts = await _context.SortMaster.Where(s => sortNos.Contains(s.SortNo)).ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            decimal weightedTotalGlm = 0;
            decimal totalMeters = 0;

            foreach (var item in productionData)
            {
                if (item.ProductionMeters.HasValue && !string.IsNullOrEmpty(item.SortNo) && sortLookup.ContainsKey(item.SortNo))
                {
                    var sort = sortLookup[item.SortNo];
                    var meters = item.ProductionMeters.Value;
                    
                    var glmVal = await _formulaService.EvaluateAsync("AverageGLM", request.FromDate, new Dictionary<string, double> { { "GLM", (double)(sort.UnsizedGlm ?? 0) } });
                    
                    totalMeters += meters;
                    weightedTotalGlm += meters * (decimal)glmVal;
                }
            }

            var avgTotalGlm = totalMeters > 0 ? Math.Round(weightedTotalGlm / totalMeters, 2) : 0;

            return Ok(new
            {
                labels = new[] { "Avg Warp GLM", "Avg Weft GLM", "Avg GLM" },
                series = new decimal[] { 0m, 0m, avgTotalGlm }
            });
        }

        [HttpPost("GetDataGSM")]
        [PeeVee.API.Attributes.PagePermission("Average Reports")]
        public async Task<ActionResult<object>> GetDataGSM([FromBody] ExternalReportRequest request)
        {
            var query = _context.DailyProduction.AsQueryable()
                .Where(p => p.ProductionDate.Date >= request.FromDate.Date &&
                            p.ProductionDate.Date <= request.ToDate.Date);

            var productionData = await query
                .Select(p => new { p.SortNo, p.ProductionMeters })
                .ToListAsync();

            if (!productionData.Any())
                return Ok(new { labels = new[] { "Avg Warp GSM", "Avg Weft GSM", "Avg GSM" }, series = new[] { 0.0, 0.0, 0.0 } });

            var sortNos = productionData.Select(p => p.SortNo).Distinct().ToList();
            var sorts = await _context.SortMaster.Where(s => sortNos.Contains(s.SortNo)).ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            decimal weightedTotalGsm = 0;
            decimal totalMeters = 0;

            foreach (var item in productionData)
            {
                if (item.ProductionMeters.HasValue && !string.IsNullOrEmpty(item.SortNo) && sortLookup.ContainsKey(item.SortNo))
                {
                    var sort = sortLookup[item.SortNo];
                    var meters = item.ProductionMeters.Value;

                    var gsmVal = await _formulaService.EvaluateAsync("AverageGSM", request.FromDate, new Dictionary<string, double> { { "GSM", (double)(sort.UnsizedGsm ?? 0) } });

                    totalMeters += meters;
                    weightedTotalGsm += meters * (decimal)gsmVal;
                }
            }

            var avgTotalGsm = totalMeters > 0 ? Math.Round(weightedTotalGsm / totalMeters, 2) : 0;

            return Ok(new
            {
                labels = new[] { "Avg Warp GSM", "Avg Weft GSM", "Avg GSM" },
                series = new decimal[] { 0m, 0m, avgTotalGsm }
            });
        }

        [HttpPost("GetAVGCount")]
        [PeeVee.API.Attributes.PagePermission("Average Reports")]
        public async Task<ActionResult<object>> GetAVGCount([FromBody] ExternalReportRequest request)
        {
            var query = _context.DailyProduction.AsQueryable()
                .Where(p => p.ProductionDate.Date >= request.FromDate.Date &&
                            p.ProductionDate.Date <= request.ToDate.Date);

            var productionData = await query
                .Select(p => new { p.SortNo, p.ProductionMeters })
                .ToListAsync();

            if (!productionData.Any())
                return Ok(new { labels = new[] { "Avg Warp Count", "Avg Weft Count", "Avg Count" }, series = new[] { 0.0, 0.0, 0.0 } });

            var sortNos = productionData.Select(p => p.SortNo).Distinct().ToList();
            var sorts = await _context.SortMaster.Where(s => sortNos.Contains(s.SortNo)).ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            decimal weightedWarpCount = 0;
            decimal weightedWeftCount = 0;
            decimal totalMeters = 0;

            foreach (var item in productionData)
            {
                if (item.ProductionMeters.HasValue && !string.IsNullOrEmpty(item.SortNo) && sortLookup.ContainsKey(item.SortNo))
                {
                    var sort = sortLookup[item.SortNo];
                    var meters = item.ProductionMeters.Value;

                    decimal warpVal = ParseCount(sort.WarpCount1);
                    decimal weftVal = ParseCount(sort.WeftCount1);

                    var warpCountVal = await _formulaService.EvaluateAsync("AverageCount", request.FromDate, new Dictionary<string, double> { { "Count", (double)warpVal } });
                    var weftCountVal = await _formulaService.EvaluateAsync("AverageCount", request.FromDate, new Dictionary<string, double> { { "Count", (double)weftVal } });

                    totalMeters += meters;
                    weightedWarpCount += meters * (decimal)warpCountVal;
                    weightedWeftCount += meters * (decimal)weftCountVal;
                }
            }

            var avgWarp = totalMeters > 0 ? Math.Round(weightedWarpCount / totalMeters, 2) : 0;
            var avgWeft = totalMeters > 0 ? Math.Round(weightedWeftCount / totalMeters, 2) : 0;
            var avgTotal = Math.Round((avgWarp + avgWeft) / 2, 2);

            return Ok(new
            {
                labels = new[] { "Avg Warp Count", "Avg Weft Count", "Avg Count" },
                series = new[] { avgWarp, avgWeft, avgTotal }
            });
        }

        private decimal ParseCount(string? countStr)
        {
            if (string.IsNullOrEmpty(countStr)) return 0;
            var digits = new string(countStr.Where(c => char.IsDigit(c) || c == '.').ToArray());
            if (decimal.TryParse(digits, out decimal val)) return val;
            return 0;
        }
    }
}
