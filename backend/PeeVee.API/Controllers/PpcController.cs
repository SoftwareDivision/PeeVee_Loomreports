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

        private DateTime ToUtc(DateTime dt) => 
            DateTime.SpecifyKind(dt, DateTimeKind.Utc);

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
                var fromDate = ToUtc((from ?? DateTime.UtcNow.AddDays(-1)).Date);
                var toDate   = ToUtc((to   ?? DateTime.UtcNow.AddDays(-1)).Date.AddDays(1).AddTicks(-1));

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
                var advices    = _ppc.AdvicesFull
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
                var fromDate = ToUtc((from ?? DateTime.UtcNow).Date);
                var toDate   = ToUtc((to   ?? DateTime.UtcNow).Date.AddDays(1).AddTicks(-1));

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
                var fromDate = ToUtc((from ?? DateTime.UtcNow).Date);
                var toDate   = ToUtc((to   ?? DateTime.UtcNow).Date.AddDays(1).AddTicks(-1));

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

        // ── Advices ──────────────────────────────────────────────────────────
        [HttpGet("advices")]
        public IActionResult GetAdvices([FromQuery] string? type)
        {
            var query = _ppc.AdvicesFull.AsQueryable();
            if (!string.IsNullOrEmpty(type))
                query = query.Where(a => a.advicetype == type);
            return Ok(query.OrderByDescending(a => a.mfgdt).ToList());
        }

        // ── Yarn Requirements ────────────────────────────────────────────────
        [HttpGet("yarn-requirements")]
        public IActionResult GetYarnRequirements()
        {
            var data = _ppc.YarnRequirements
                .Where(a => a.compflag == "0")
                .OrderByDescending(a => a.mfgdt)
                .ToList();
            return Ok(data);
        }

        // ── Weft Requirement ─────────────────────────────────────────────────
        [HttpGet("weft-requirement")]
        public IActionResult GetWeftRequirement(
            [FromQuery] DateTime? from,
            [FromQuery] DateTime? to)
        {
            var fromDate = ToUtc(from ?? DateTime.Today.AddDays(-1));
            var toDate = ToUtc(to ?? DateTime.Today);
            var data = _ppc.LoomProductions
                .Where(l => l.productiondate >= fromDate && 
                            l.productiondate <= toDate)
                .OrderByDescending(l => l.productiondate)
                .ToList();
            return Ok(data);
        }

        // ── Manufacturing Advice ─────────────────────────────────────────────
        [HttpGet("manufacturing-advice")]
        public IActionResult GetManufacturingAdvice(
            [FromQuery] DateTime? from,
            [FromQuery] DateTime? to,
            [FromQuery] string? type)
        {
            var fromDate = ToUtc(from ?? DateTime.Today.AddDays(-30));
            var toDate = ToUtc(to ?? DateTime.Today);
            var query = _ppc.AdvicesFull.AsQueryable();
            if (!string.IsNullOrEmpty(type))
                query = query.Where(a => a.advicetype == type);
            return Ok(query.OrderByDescending(a => a.mfgdt).ToList());
        }

        // ── Warp Programs ────────────────────────────────────────────────────
        [HttpGet("warp-programs")]
        public IActionResult GetWarpPrograms()
        {
            var data = _ppc.WarpPrograms
                .OrderByDescending(a => a.mfgdt)
                .ToList();
            return Ok(data);
        }

        // ── GLM Data Statistics ──────────────────────────────────────────────
        [HttpGet("glm-data")]
        public IActionResult GetGlmData()
        {
            try
            {
                var grouped = _ppc.LoomProductions
                    .GroupBy(l => l.sort)
                    .Select(g => new
                    {
                        WarpGlm = 0.0, // Data not available in DB
                        WeftGlm = 0.0, // Data not available in DB
                        ProdMtr = g.Average(x => x.productionmtr)
                    })
                    .ToList();

                var avgWarp = grouped.Any() ? grouped.Average(x => x.WarpGlm) : 0;
                var avgWeft = grouped.Any() ? grouped.Average(x => x.WeftGlm) : 0;
                var avgGlm  = grouped.Any() ? grouped.Average(x => x.ProdMtr ?? 0) : 0;

                return Ok(new
                {
                    labels = new[] { "Avg Warp GLM", "Avg Weft GLM", "Avg GLM" },
                    series = new[] { Math.Round(avgWarp, 2), Math.Round(avgWeft, 2), Math.Round(avgGlm, 2) }
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }

        // ── GSM Data Statistics ──────────────────────────────────────────────
        [HttpGet("gsm-data")]
        public IActionResult GetGsmData()
        {
            try
            {
                var grouped = _ppc.SortMaster
                    .GroupBy(s => s.sort_no)
                    .Select(g => new
                    {
                        WarpGsm = 0.0, // Data not available in DB
                        WeftGsm = 0.0, // Data not available in DB
                        TotalGsm = 0.0 // Data not available in DB
                    })
                    .ToList();

                var avgWarp = grouped.Any() ? grouped.Average(x => x.WarpGsm) : 0;
                var avgWeft = grouped.Any() ? grouped.Average(x => x.WeftGsm) : 0;
                var avgGsm  = grouped.Any() ? grouped.Average(x => x.TotalGsm) : 0;

                return Ok(new
                {
                    labels = new[] { "Avg Warp GSM", "Avg Weft GSM", "Avg GSM" },
                    series = new[] { Math.Round(avgWarp, 2), Math.Round(avgWeft, 2), Math.Round(avgGsm, 2) }
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }

        // ── Warp Count Statistics (Top 6) ────────────────────────────────────
        [HttpGet("count-data")]
        public IActionResult GetCountData()
        {
            try
            {
                var data = _ppc.SortMaster
                    .Where(s => !string.IsNullOrEmpty(s.warp_count_1))
                    .GroupBy(s => s.warp_count_1)
                    .Select(g => new
                    {
                        CountValue = g.Key!,
                        Occurrences = g.Count()
                    })
                    .OrderByDescending(x => x.Occurrences)
                    .Take(6)
                    .ToList();

                return Ok(new
                {
                    labels = data.Select(x => x.CountValue).ToArray(),
                    series = data.Select(x => x.Occurrences).ToArray()
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }
    }
}
