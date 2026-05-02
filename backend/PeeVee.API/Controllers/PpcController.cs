using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class PpcController : ControllerBase
    {
        private readonly PpcDbContext _ppc;

        public PpcController(PpcDbContext ppc)
        {
            _ppc = ppc;
        }

        // ── Avg Reed Space Percentage ────────────────────────────────────────
        /// <summary>
        /// Groups LoomStatus by sort, joins with Advices/SortMaster to get
        /// reed_space, then calculates % of looms in ranges: &lt;65, 65-67, 67-70, &gt;70
        /// </summary>
        [HttpGet("avg-reed-space")]
        public IActionResult GetAvgReedSpace(
            [FromQuery] DateTime? from,
            [FromQuery] DateTime? to)
        {
            try
            {
                var fromDate = DateTime.SpecifyKind((from ?? DateTime.UtcNow.AddDays(-1)).Date, DateTimeKind.Utc);
                var toDate   = DateTime.SpecifyKind((to   ?? DateTime.UtcNow.AddDays(-1)).Date.AddDays(1).AddTicks(-1), DateTimeKind.Utc);

                // Group loom status by sort for the date range
                var grouped = _ppc.LoomStatus
                    .Where(l => l.productiondate >= fromDate && l.productiondate <= toDate)
                    .GroupBy(l => l.sort)
                    .Select(g => new
                    {
                        SortNo        = g.Key,
                        LoomCount     = g.Select(x => x.loom).Distinct().Count(),
                        AvgRpm        = g.Average(x => x.rpm),
                        AvgEfficiency = g.Average(x => x.efficiency)
                    })
                    .ToList();

                // Preload lookups once to avoid N+1 queries
                var sortNos    = grouped.Select(g => g.SortNo).Distinct().ToList();
                var advices    = _ppc.Advices
                    .Where(a => sortNos.Contains(a.sortno))
                    .ToList();
                var sortMasters = _ppc.SortMaster
                    .Where(s => sortNos.Contains(s.sort_no))
                    .ToList();

                // Enrich each group with reed space
                var result = grouped.Select(item =>
                {
                    var advice     = advices.FirstOrDefault(a => a.sortno == item.SortNo);
                    var sortMaster = sortMasters.FirstOrDefault(s => s.sort_no == item.SortNo);
                    var reedSpace  = advice?.loomreedspace ?? sortMaster?.reed_space ?? "0";

                    return new
                    {
                        item.SortNo,
                        item.LoomCount,
                        item.AvgRpm,
                        item.AvgEfficiency,
                        ReedSpace = reedSpace
                    };
                }).ToList();

                var total = result.Sum(x => x.LoomCount);
                double Pct(int count) => total > 0 ? Math.Round((double)count / total * 100, 2) : 0;
                double Parse(string? s) => double.TryParse(s, out var v) ? v : 0;

                return Ok(new
                {
                    data = result,
                    percentages = new
                    {
                        lessThan65    = Pct(result.Where(x => Parse(x.ReedSpace) < 65).Sum(x => x.LoomCount)),
                        from65to67    = Pct(result.Where(x => { var v = Parse(x.ReedSpace); return v >= 65 && v < 67; }).Sum(x => x.LoomCount)),
                        from67to70    = Pct(result.Where(x => { var v = Parse(x.ReedSpace); return v >= 67 && v < 70; }).Sum(x => x.LoomCount)),
                        greaterThan70 = Pct(result.Where(x => Parse(x.ReedSpace) >= 70).Sum(x => x.LoomCount))
                    }
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }

        // ── Daily Report ─────────────────────────────────────────────────────
        [HttpGet("daily-report")]
        public IActionResult GetDailyReport(
            [FromQuery] DateTime? from,
            [FromQuery] DateTime? to)
        {
            try
            {
                // Npgsql requires DateTimeKind.Utc for 'timestamp with time zone' columns
                var fromDate = DateTime.SpecifyKind((from ?? DateTime.UtcNow).Date, DateTimeKind.Utc);
                var toDate   = DateTime.SpecifyKind((to   ?? DateTime.UtcNow).Date.AddDays(1).AddTicks(-1), DateTimeKind.Utc);

                var data = _ppc.DailyReport
                    .Where(d => d.ddate >= fromDate && d.ddate <= toDate)
                    .OrderByDescending(d => d.ddate)
                    .ToList();

                return Ok(data);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }

        // ── Reed Master ──────────────────────────────────────────────────────
        [HttpGet("reed-master")]
        public IActionResult GetReedMaster()
        {
            try
            {
                return Ok(_ppc.ReedMaster.OrderBy(r => r.reed_type).ToList());
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }

        // ── Yarn Master ──────────────────────────────────────────────────────
        [HttpGet("yarn-master")]
        public IActionResult GetYarnMaster()
        {
            try
            {
                return Ok(_ppc.YarnMaster.OrderBy(y => y.yarn_type).ToList());
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }

        // ── Sort Master ──────────────────────────────────────────────────────
        [HttpGet("sort-master")]
        public IActionResult GetSortMaster()
        {
            try
            {
                return Ok(_ppc.SortMaster.OrderBy(s => s.sort_no).ToList());
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }

        // ── Loom Status ──────────────────────────────────────────────────────
        [HttpGet("loom-status")]
        public IActionResult GetLoomStatus(
            [FromQuery] DateTime? from,
            [FromQuery] DateTime? to,
            [FromQuery] string?   sort,
            [FromQuery] string?   loom)
        {
            try
            {
                var fromDate = DateTime.SpecifyKind((from ?? DateTime.UtcNow).Date, DateTimeKind.Utc);
                var toDate   = DateTime.SpecifyKind((to   ?? DateTime.UtcNow).Date.AddDays(1).AddTicks(-1), DateTimeKind.Utc);

                var query = _ppc.LoomStatus
                    .Where(l => l.productiondate >= fromDate && l.productiondate <= toDate);

                if (!string.IsNullOrWhiteSpace(sort))
                    query = query.Where(l => l.sort == sort);

                if (!string.IsNullOrWhiteSpace(loom))
                    query = query.Where(l => l.loom == loom);

                return Ok(query.OrderByDescending(l => l.productiondate).ToList());
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }
    }
}
