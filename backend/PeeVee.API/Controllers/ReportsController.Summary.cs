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

        private static readonly System.Net.Http.HttpClient _httpClient = new System.Net.Http.HttpClient();

        [HttpPost("GetDataGLM")]
        [PeeVee.API.Attributes.PagePermission("Average Reports")]
        public async Task<ActionResult<object>> GetDataGLM([FromBody] ExternalReportRequest request, [FromServices] Microsoft.Extensions.Configuration.IConfiguration config)
        {
            try
            {
                var baseUrl = config["ExternalApi:ReportBaseUrl"] ?? "http://localhost:4220/api/Report";
                var response = await _httpClient.PostAsJsonAsync($"{baseUrl}/GetDataGLM", request);
                if (response.IsSuccessStatusCode)
                {
                    var result = await response.Content.ReadFromJsonAsync<object>();
                    return Ok(result);
                }
                return StatusCode((int)response.StatusCode, "Failed to fetch from external API");
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        [HttpPost("GetDataGSM")]
        [PeeVee.API.Attributes.PagePermission("Average Reports")]
        public async Task<ActionResult<object>> GetDataGSM([FromBody] ExternalReportRequest request, [FromServices] Microsoft.Extensions.Configuration.IConfiguration config)
        {
            try
            {
                var baseUrl = config["ExternalApi:ReportBaseUrl"] ?? "http://localhost:4220/api/Report";
                var response = await _httpClient.PostAsJsonAsync($"{baseUrl}/GetDataGSM", request);
                if (response.IsSuccessStatusCode)
                {
                    var result = await response.Content.ReadFromJsonAsync<object>();
                    return Ok(result);
                }
                return StatusCode((int)response.StatusCode, "Failed to fetch from external API");
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        [HttpPost("GetAVGCount")]
        [PeeVee.API.Attributes.PagePermission("Average Reports")]
        public async Task<ActionResult<object>> GetAVGCount([FromBody] ExternalReportRequest request, [FromServices] Microsoft.Extensions.Configuration.IConfiguration config)
        {
            try
            {
                var baseUrl = config["ExternalApi:ReportBaseUrl"] ?? "http://localhost:4220/api/Report";
                var response = await _httpClient.PostAsJsonAsync($"{baseUrl}/GetAVGCount", request);
                if (response.IsSuccessStatusCode)
                {
                    var result = await response.Content.ReadFromJsonAsync<object>();
                    return Ok(result);
                }
                return StatusCode((int)response.StatusCode, "Failed to fetch from external API");
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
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
