using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.DTOs;
using PeeVee.API.Models.Domain;

namespace PeeVee.API.Controllers
{
    public partial class ReportsController
    {
        // GET: api/report/loomstatus-report
        [HttpGet("loomstatus-report")]
        [PeeVee.API.Attributes.PagePermission("Loom Status Report")]
        public async Task<ActionResult<LoomStatusReportDto>> GetLoomStatusReport(
            [FromQuery] DateOnly? date = null,
            [FromQuery] int? loomNo = null,
            [FromQuery] string? sortNo = null)
        {
            var query = _context.LoomStatus
                .Include(ls => ls.LoomMaster)
                .Include(ls => ls.SortMaster)
                .AsQueryable();

            // Apply filters
            if (date.HasValue)
            {
                query = query.Where(ls => ls.ProductionDate == date.Value);
            }

            if (loomNo.HasValue)
            {
                query = query.Where(ls => ls.LoomNo == loomNo.Value);
            }

            if (!string.IsNullOrWhiteSpace(sortNo))
            {
                query = query.Where(ls => ls.SortNo.Contains(sortNo));
            }

            var rawRecords = await query
                .OrderByDescending(ls => ls.ProductionDate)
                .ThenBy(ls => ls.LoomNo)
                .ToListAsync();

            // Fetch snapshots to enrich the records with historical technical details
            var dates = rawRecords.Select(r => r.ProductionDate).Distinct().ToList();
            var snapshots = await _context.SortAssignmentSnapshots
                .Where(s => dates.Contains(s.ProductionDate))
                .ToListAsync();
            
            var snapLookup = snapshots
                .GroupBy(s => (s.ProductionDate, s.LoomNo, s.SortNo))
                .ToDictionary(g => g.Key, g => g.First());

            var records = rawRecords.Select(ls => {
                var loomNoStr = ls.LoomNo.ToString();
                var snap = snapLookup.ContainsKey((ls.ProductionDate, loomNoStr, ls.SortNo)) 
                           ? snapLookup[(ls.ProductionDate, loomNoStr, ls.SortNo)] : null;
                
                return new LoomStatusRecordDto
                {
                    LoomStatusId = ls.LoomStatusId,
                    ProductionDate = ls.ProductionDate,
                    LoomNo = ls.LoomNo,
                    LoomShed = ls.LoomMaster != null ? ls.LoomMaster.WvgShed : null,
                    LoomType = ls.LoomMaster != null ? ls.LoomMaster.LoomType : null,
                    SortNo = ls.SortNo,
                    EPI = ls.EPI ?? 0,
                    PPI = ls.PPI ?? 0,
                    Description = ls.Description,
                    SortWeave = snap?.Weave ?? ls.SortMaster?.Weave,
                    SortHsnCode = snap?.HsnCode ?? ls.SortMaster?.HsnCode
                };
            }).ToList();

            var result = new LoomStatusReportDto
            {
                Records = records,
                TotalRecords = records.Count,
                FilterDate = date,
                FilterLoomNo = loomNo,
                FilterSortNo = sortNo
            };

            return Ok(result);
        }
    }

    public class LoomStatusReportDto
    {
        public List<LoomStatusRecordDto> Records { get; set; } = new();
        public int TotalRecords { get; set; }
        public DateOnly? FilterDate { get; set; }
        public int? FilterLoomNo { get; set; }
        public string? FilterSortNo { get; set; }
    }

    public class LoomStatusRecordDto
    {
        public int LoomStatusId { get; set; }
        public DateOnly ProductionDate { get; set; }
        public int LoomNo { get; set; }
        public string? LoomShed { get; set; }
        public string? LoomType { get; set; }
        public string SortNo { get; set; } = string.Empty;
        public decimal EPI { get; set; }
        public decimal PPI { get; set; }
        public string? Description { get; set; }
        public string? SortWeave { get; set; }
        public string? SortHsnCode { get; set; }
    }
}
