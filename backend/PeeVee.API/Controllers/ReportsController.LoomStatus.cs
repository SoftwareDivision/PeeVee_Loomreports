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

            var records = await query
                .OrderByDescending(ls => ls.ProductionDate)
                .ThenBy(ls => ls.LoomNo)
                .Select(ls => new LoomStatusRecordDto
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
                    SortWeave = ls.SortMaster != null ? ls.SortMaster.Weave : null,
                    SortHsnCode = ls.SortMaster != null ? ls.SortMaster.HsnCode : null
                })
                .ToListAsync();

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
