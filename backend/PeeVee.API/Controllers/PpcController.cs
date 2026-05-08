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

        private sealed record FabricSpec(
            string? ReedSpace,
            string? WarpCount1,
            string? WarpYarnType1,
            string? WarpCount2,
            string? WarpYarnType2,
            string? WeftCount1,
            string? WeftYarnType1,
            string? WeftCount2,
            string? WeftYarnType2,
            string? WeftCount3,
            string? WeftYarnType3,
            string? Epi1,
            string? Epi2,
            string? Pick1,
            string? Pick2,
            string? Pick3);

        private sealed record DashboardYarnRequirementRow(
            string? count,
            string? material,
            string qty);

        private static bool HasValue(string? value) =>
            !string.IsNullOrWhiteSpace(value) && value != "-";

        private static string NormalizeKey(string? value) =>
            string.IsNullOrWhiteSpace(value)
                ? string.Empty
                : string.Concat(value.Trim().ToLowerInvariant().Where(c => !char.IsWhiteSpace(c)));

        private static double ToDouble(string? value)
        {
            if (double.TryParse(value, out var result))
                return result;

            return 0;
        }

        private double YarnCountValue(string? count, string? materialType)
        {
            if (!HasValue(count))
                return 0;

            var normalizedCount = count!.Trim();
            var normalizedMaterialType = NormalizeKey(materialType);

            var mapped = _ppc.YarnMaster
                .Where(y => y.count != null &&
                            y.count.Trim() == normalizedCount &&
                            y.material_type != null &&
                            y.material_type.Trim().ToLower().Replace(" ", "") == normalizedMaterialType)
                .Select(y => y.countnew)
                .FirstOrDefault();

            if (!HasValue(mapped))
            {
                var byCount = _ppc.YarnMaster
                    .Where(y => y.count != null && y.count.Trim() == normalizedCount)
                    .Select(y => y.countnew)
                    .Where(HasValue)
                    .Distinct()
                    .ToList();

                if (byCount.Count == 1)
                    mapped = byCount[0];
            }

            return ToDouble(HasValue(mapped) ? mapped : normalizedCount);
        }

        private FabricSpec? GetFabricSpec(string? sortNo)
        {
            if (!HasValue(sortNo))
                return null;

            var normalizedSortNo = sortNo!.Trim();

            var advice = _ppc.AdvicesFull.FirstOrDefault(a => a.sortno != null && a.sortno.Trim() == normalizedSortNo);
            if (advice != null)
            {
                return new FabricSpec(
                    advice.loomreedspace,
                    advice.warp_count_1, advice.warp_yarn_type_1,
                    advice.warp_count_2, advice.warp_yarn_type_2,
                    advice.weft_count_1, advice.weft_yarn_type_1,
                    advice.weft_count_2, advice.weft_yarn_type_2,
                    advice.weft_count_3, advice.weft_yarn_type_3,
                    advice.loomepi_1, advice.loomepi_2,
                    advice.loompick_1, advice.loompick_2, advice.loompick_3);
            }

            var subSort = _ppc.SubSort.FirstOrDefault(s => s.sortno != null && s.sortno.Trim() == normalizedSortNo);
            if (subSort != null)
            {
                return new FabricSpec(
                    subSort.loomreedspace,
                    subSort.warp_count_1, subSort.warp_yarn_type_1,
                    subSort.warp_count_2, subSort.warp_yarn_type_2,
                    subSort.weft_count_1, subSort.weft_yarn_type_1,
                    subSort.weft_count_2, subSort.weft_yarn_type_2,
                    subSort.weft_count_3, subSort.weft_yarn_type_3,
                    subSort.loomepi_1, subSort.loomepi_2,
                    subSort.loompick_1, subSort.loompick_2, subSort.loompick_3);
            }

            var sort = _ppc.SortMaster.FirstOrDefault(s => s.sort_no != null && s.sort_no.Trim() == normalizedSortNo);
            if (sort == null)
                return null;

            return new FabricSpec(
                sort.reed_space,
                sort.warp_count_1, sort.warp_yarn_type_1,
                sort.warp_count_2, sort.warp_yarn_type_2,
                sort.weft_count_1, sort.weft_yarn_type_1,
                sort.weft_count_2, sort.weft_yarn_type_2,
                sort.weft_count_3, sort.weft_yarn_type_3,
                sort.ends_inch_1, sort.ends_inch_2,
                sort.picks_inch_1, sort.picks_inch_2, sort.picks_inch_3);
        }

        private (double warp, double weft) CalculateGlm(FabricSpec? spec)
        {
            var parts = CalculateGlmParts(spec);
            return (SafeNumber(parts.warp1 + parts.warp2), SafeNumber(parts.weft1 + parts.weft2 + parts.weft3));
        }

        private (double warp1, double warp2, double weft1, double weft2, double weft3) CalculateGlmParts(FabricSpec? spec)
        {
            if (spec == null)
                return (0, 0, 0, 0, 0);

            var reedSpace = ToDouble(spec.ReedSpace);
            var warp1 = ToDouble(spec.Epi1) * reedSpace / 1693 / YarnCountValue(spec.WarpCount1, spec.WarpYarnType1) * 1.1 * 1000;
            var warp2 = HasValue(spec.Epi2)
                ? ToDouble(spec.Epi2) * reedSpace / 1693 / YarnCountValue(spec.WarpCount2, spec.WarpYarnType2) * 1.1 * 1000
                : 0;
            var weft1 = ToDouble(spec.Pick1) * reedSpace / 1693 / YarnCountValue(spec.WeftCount1, spec.WeftYarnType1) * 1000;
            var weft2 = HasValue(spec.Pick2)
                ? ToDouble(spec.Pick2) * reedSpace / 1693 / YarnCountValue(spec.WeftCount2, spec.WeftYarnType2) * 1000
                : 0;
            var weft3 = HasValue(spec.Pick3)
                ? ToDouble(spec.Pick3) * reedSpace / 1693 / YarnCountValue(spec.WeftCount3, spec.WeftYarnType3) * 1000
                : 0;

            return (SafeNumber(warp1), SafeNumber(warp2), SafeNumber(weft1), SafeNumber(weft2), SafeNumber(weft3));
        }

        private (double warp, double weft) CalculateGsm(FabricSpec? spec)
        {
            if (spec == null)
                return (0, 0);

            var warp1 = ToDouble(spec.Epi1) / YarnCountValue(spec.WarpCount1, spec.WarpYarnType1) * 1.1 * 25.6;
            var warp2 = HasValue(spec.Epi2)
                ? ToDouble(spec.Epi2) / YarnCountValue(spec.WarpCount2, spec.WarpYarnType2) * 1.1 * 25.6
                : 0;
            var weft1 = ToDouble(spec.Pick1) / YarnCountValue(spec.WeftCount1, spec.WeftYarnType1) * 25.6;
            var weft2 = HasValue(spec.Pick2)
                ? ToDouble(spec.Pick2) / YarnCountValue(spec.WeftCount2, spec.WeftYarnType2) * 25.6
                : 0;
            var weft3 = HasValue(spec.Pick3)
                ? ToDouble(spec.Pick3) / YarnCountValue(spec.WeftCount3, spec.WeftYarnType3) * 25.6
                : 0;

            return (SafeNumber(warp1 + warp2), SafeNumber(weft1 + weft2 + weft3));
        }

        private static double SafeNumber(double value) =>
            double.IsNaN(value) || double.IsInfinity(value) ? 0 : value;

        private static object ChartResponse(string[] labels, double[] series) => new
        {
            labels,
            series = series.Select(v => Math.Round(SafeNumber(v), 2)).ToArray()
        };

        private static DateTime UtcDateStart(DateTime date) =>
            DateTime.SpecifyKind(date.Date, DateTimeKind.Utc);

        private static DateTime UtcDateEndExclusive(DateTime date) =>
            UtcDateStart(date).AddDays(1);

        private DateOnly? LatestLoomStatusDate() =>
            _ppc.LoomStatus
                .Where(l => l.productiondate != null)
                .Select(l => DateOnly.FromDateTime(l.productiondate!.Value))
                .OrderByDescending(d => d)
                .FirstOrDefault();

        private DateOnly? LatestLoomProductionDate() =>
            _ppc.LoomProductions
                .Where(l => l.productiondate != null)
                .Select(l => DateOnly.FromDateTime(l.productiondate!.Value))
                .OrderByDescending(d => d)
                .FirstOrDefault();

        private DateOnly? LatestDailyReportDate() =>
            _ppc.DailyReport
                .Where(d => d.ddate != null || d.gendate != null)
                .Select(d => DateOnly.FromDateTime((d.ddate ?? d.gendate)!.Value))
                .OrderByDescending(d => d)
                .FirstOrDefault();

        private DateTime? LatestWeftRequirementDate() =>
            _ppc.WeftRequirements
                .Where(w => w.report_date != null)
                .Select(w => w.report_date!.Value.Date)
                .OrderByDescending(d => d)
                .FirstOrDefault();

        [HttpGet("dashboard/counts")]
        public IActionResult GetDashboardCounts()
        {
            return Ok(new
            {
                advices = _ppc.AdvicesFull.Count(a => a.compflag == "0"),
                yarnReqNo = _ppc.YarnRequirements.Count(y => y.compflag == "0"),
                warpNo = _ppc.YarnRequirements.Count(y => y.compflag == "0")
            });
        }

        [HttpGet("dashboard/yarn-requirements")]
        public IActionResult GetDashboardYarnRequirements()
        {
            var advices = _ppc.AdvicesFull.ToList();
            var rows = _ppc.YarnRequirements
                .ToList()
                .Join(
                    advices,
                    yr => new { yr.orderdate, yr.orderno, yr.sortno },
                    adv => new { orderdate = adv.advicedate, orderno = adv.adviceno, adv.sortno },
                    (yr, adv) => new
                    {
                        Count = adv.warp_count_1,
                        Material = adv.warp_yarn_type_1,
                        Quantity = ToDouble(yr.req_bal_warp_yarn_qty_count1)
                    })
                .Where(x => x.Quantity > 0)
                .GroupBy(x => new { x.Count, x.Material })
                .Select(g => new
                {
                    count = g.Key.Count,
                    material = g.Key.Material,
                    qty = Math.Round(g.Sum(x => x.Quantity), 2).ToString("0.##")
                })
                .OrderBy(x => x.count)
                .ToList();

            return Ok(rows);
        }

        [HttpGet("dashboard")]
        public IActionResult GetDashboardSummary()
        {
            try
            {
                var counts = new
                {
                    advices = _ppc.AdvicesFull.Count(a => a.compflag == "0"),
                    yarnReqNo = _ppc.YarnRequirements.Count(y => y.compflag == "0"),
                    warpNo = _ppc.YarnRequirements.Count(y => y.compflag == "0")
                };

                var yarnRequirements = GetDashboardYarnRequirementsData();
                var reedSpacePercentages = GetReedSpacePercentageData();
                var dailyReport = GetDailyReportData();
                var glmChart = GetGlmChartData();
                var gsmChart = GetGsmChartData();
                var countChart = GetCountChartData();

                return Ok(new
                {
                    counts,
                    yarnRequirements,
                    reedSpacePercentages,
                    dailyReport,
                    glmChart,
                    gsmChart,
                    countChart
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }

        // ── Avg Reed Space Percentage ────────────────────────────────────────
        /// <summary>
        /// Groups LoomStatus by sort, joins with Advices/SortMaster to get
        /// reed_space, then calculates % of looms in ranges: &lt;65, 65-67, 67-70, &gt;70
        /// </summary>
        [HttpGet("avg-reed-space")]
        public IActionResult GetAvgReedSpace(
            [FromQuery] DateOnly? from,
            [FromQuery] DateOnly? to)
        {
            try
            {
                var fromDate = UtcDateStart(from?.ToDateTime(TimeOnly.MinValue) ?? DateTime.UtcNow.AddDays(-1));
                var toDateExclusive = UtcDateEndExclusive(to?.ToDateTime(TimeOnly.MinValue) ?? fromDate);

                var query = _ppc.LoomStatus
                    .Where(l => l.productiondate != null &&
                                l.productiondate.Value >= fromDate &&
                                l.productiondate.Value < toDateExclusive);

                if (!query.Any())
                {
                    var latest = LatestLoomStatusDate();
                    if (latest != null)
                    {
                        var latestStart = UtcDateStart(latest.Value.ToDateTime(TimeOnly.MinValue));
                        var latestEndExclusive = latestStart.AddDays(1);

                        query = _ppc.LoomStatus
                            .Where(l => l.productiondate != null &&
                                        l.productiondate.Value >= latestStart &&
                                        l.productiondate.Value < latestEndExclusive);
                    }
                }

                // Group loom status by sort for the selected/fallback date range
                var grouped = query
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
                var subSorts = _ppc.SubSort
                    .Where(s => sortNos.Contains(s.sortno))
                    .ToList();
                var sortMasters = _ppc.SortMaster
                    .Where(s => sortNos.Contains(s.sort_no))
                    .ToList();

                // Enrich each group with reed space
                var result = grouped.Select(item =>
                {
                    var advice     = advices.FirstOrDefault(a => a.sortno == item.SortNo);
                    var subSort    = subSorts.FirstOrDefault(s => s.sortno == item.SortNo);
                    var sortMaster = sortMasters.FirstOrDefault(s => s.sort_no == item.SortNo);
                    var reedSpace  = advice?.loomreedspace ?? subSort?.loomreedspace ?? sortMaster?.reed_space ?? "0";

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
                        from67to75    = Pct(result.Where(x => { var v = Parse(x.ReedSpace); return v >= 67 && v < 75; }).Sum(x => x.LoomCount)),
                        greaterThanOrEqual75 = Pct(result.Where(x => Parse(x.ReedSpace) >= 75).Sum(x => x.LoomCount))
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
            [FromQuery] DateOnly? from,
            [FromQuery] DateOnly? to)
        {
            try
            {
                var fromDate = UtcDateStart(from?.ToDateTime(TimeOnly.MinValue) ?? DateTime.UtcNow.AddDays(-1));
                var toDateExclusive = UtcDateEndExclusive(to?.ToDateTime(TimeOnly.MinValue) ?? fromDate);

                var query = _ppc.DailyReport
                    .Where(d => (d.ddate != null || d.gendate != null) &&
                                (d.ddate ?? d.gendate)!.Value >= fromDate &&
                                (d.ddate ?? d.gendate)!.Value < toDateExclusive)
                    .OrderByDescending(d => d.ddate ?? d.gendate);

                var data = query.ToList();

                if (data.Count == 0)
                {
                    var latest = LatestDailyReportDate();
                    if (latest != null)
                    {
                        var latestStart = UtcDateStart(latest.Value.ToDateTime(TimeOnly.MinValue));
                        var latestEndExclusive = latestStart.AddDays(1);

                        data = _ppc.DailyReport
                            .Where(d => (d.ddate != null || d.gendate != null) &&
                                        (d.ddate ?? d.gendate)!.Value >= latestStart &&
                                        (d.ddate ?? d.gendate)!.Value < latestEndExclusive)
                            .OrderByDescending(d => d.ddate ?? d.gendate)
                            .ToList();
                    }
                }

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
            [FromQuery] DateOnly? from,
            [FromQuery] DateOnly? to,
            [FromQuery] string?   sort,
            [FromQuery] string?   loom)
        {
            try
            {
                var fromDate = UtcDateStart(from?.ToDateTime(TimeOnly.MinValue) ?? DateTime.UtcNow);
                var toDateExclusive = UtcDateEndExclusive(to?.ToDateTime(TimeOnly.MinValue) ?? fromDate);

                var query = _ppc.LoomStatus
                    .Where(l => l.productiondate != null &&
                                l.productiondate.Value >= fromDateUtc &&
                                l.productiondate.Value < toDateExclusive);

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

        // ── Loom Status Grouped ──────────────────────────────────────────────
        [HttpGet("loom-status-grouped")]
        public IActionResult GetLoomStatusGrouped(
            [FromQuery] DateOnly? from,
            [FromQuery] DateOnly? to,
            [FromQuery] string?   sort,
            [FromQuery] string?   loom)
        {
            try
            {
                var fromDate = UtcDateStart(from?.ToDateTime(TimeOnly.MinValue) ?? DateTime.UtcNow);
                var toDateExclusive = UtcDateEndExclusive(to?.ToDateTime(TimeOnly.MinValue) ?? fromDate);

                var query = _ppc.LoomStatus
                    .GroupJoin(
                        _ppc.SortMaster,
                        ls => ls.sort,
                        sm => sm.sort_no,
                        (ls, smGroup) => new { LoomStatus = ls, SortMasterGroup = smGroup }
                    )
                    .SelectMany(
                        x => x.SortMasterGroup.DefaultIfEmpty(),
                        (x, sm) => new { x.LoomStatus, SortMaster = sm }
                    )
                    .Where(x => x.LoomStatus.productiondate != null &&
                                x.LoomStatus.productiondate.Value >= fromDate &&
                                x.LoomStatus.productiondate.Value < toDateExclusive);

                if (!string.IsNullOrWhiteSpace(sort))
                    query = query.Where(x => x.LoomStatus.sort == sort);

                if (!string.IsNullOrWhiteSpace(loom))
                    query = query.Where(x => x.LoomStatus.loom == loom);

                var groupedData = query
                    .GroupBy(x => x.LoomStatus.sort)
                    .Select(g => new
                    {
                        SortNo = g.Key,
                        AllLooms = g.Select(x => x.LoomStatus.loom).Where(l => l != null).Distinct().ToList(),
                        LoomCount = g.Select(x => x.LoomStatus.loom).Where(l => l != null).Distinct().Count(),
                        AvgRPM = Math.Round(g.Average(x => x.LoomStatus.rpm ?? 0), 2),
                        AvgEfficiency = Math.Round(g.Average(x => x.LoomStatus.efficiency ?? 0), 2),
                        Desc = g.Select(x => x.SortMaster != null
                            ? x.SortMaster.warp_count_1 + " " + x.SortMaster.warp_yarn_type_1 +
                              (string.IsNullOrWhiteSpace(x.SortMaster.warp_count_2) ? "" : " + " + x.SortMaster.warp_count_2 + " " + x.SortMaster.warp_yarn_type_2) + " X " +
                              x.SortMaster.weft_count_1 + " " + x.SortMaster.weft_yarn_type_1 +
                              (string.IsNullOrWhiteSpace(x.SortMaster.weft_count_2) ? "" : " + " + x.SortMaster.weft_count_2 + " " + x.SortMaster.weft_yarn_type_2) +
                              (string.IsNullOrWhiteSpace(x.SortMaster.weft_count_3) ? "" : " + " + x.SortMaster.weft_count_3 + " " + x.SortMaster.weft_yarn_type_3) +
                              " / " + x.SortMaster.reedcount + " X " +
                              ((string.IsNullOrWhiteSpace(x.SortMaster.picks_inch_1) ? 0 : double.Parse(x.SortMaster.picks_inch_1)) +
                               (string.IsNullOrWhiteSpace(x.SortMaster.picks_inch_2) ? 0 : double.Parse(x.SortMaster.picks_inch_2)) +
                               (string.IsNullOrWhiteSpace(x.SortMaster.picks_inch_3) ? 0 : double.Parse(x.SortMaster.picks_inch_3))) +
                              " , " + x.SortMaster.weave + " " + x.SortMaster.direction
                            : "No Data"
                        ).FirstOrDefault()
                    })
                    .OrderBy(e => e.SortNo)
                    .ToList();

                return Ok(groupedData);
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
            var lowerType = type?.ToLower() ?? "";

            if (lowerType == "subsort advice")
            {
                var data = _ppc.SubSort.Where(a => a.advicetype == "SubSort Advice").OrderByDescending(a => a.mfgdt).ToList();
                return Ok(data);
            }
            
            if (lowerType == "revised advice")
            {
                var data = _ppc.RevisedAdvices.OrderByDescending(a => a.advicedate).ToList();
                return Ok(data);
            }

            var query = _ppc.AdvicesFull.AsQueryable();
            if (!string.IsNullOrEmpty(type))
            {
                query = query.Where(a => a.advicetype != null && a.advicetype.ToLower() == lowerType);
            }
            return Ok(query.OrderByDescending(a => a.mfgdt).ToList());
        }

        // ── Yarn Requirements ────────────────────────────────────────────────
        [HttpGet("yarn-requirements")]
        public IActionResult GetYarnRequirements()
        {
            var data = _ppc.AdvicesFull
                .Where(a => a.compflag == "0")
                .OrderByDescending(a => a.advicedate)
                .ThenByDescending(a => a.id)
                .ToList();
            return Ok(data);
        }

        // ── Weft Requirement ─────────────────────────────────────────────────
        [HttpGet("weft-requirement")]
        public IActionResult GetWeftRequirement(
            [FromQuery] DateOnly? from,
            [FromQuery] DateOnly? to)
        {
            var fromDate = UtcDateStart(from ?? DateTime.UtcNow.AddDays(-1));
            var toDateExclusive = UtcDateEndExclusive(to ?? DateTime.UtcNow);

            var query = _ppc.WeftRequirements
                .Where(w => w.report_date != null &&
                            w.report_date.Value >= fromDate &&
                            w.report_date.Value < toDateExclusive);

            if (!query.Any())
            {
                var latest = LatestWeftRequirementDate();
                if (latest != null)
                {
                    var latestStart = UtcDateStart(latest.Value);
                    var latestEndExclusive = latestStart.AddDays(1);

                    query = _ppc.WeftRequirements
                        .Where(w => w.report_date != null &&
                                    w.report_date.Value >= latestStart &&
                                    w.report_date.Value < latestEndExclusive);
                }
            }

            var data = query
                .OrderByDescending(w => w.report_date)
                .ThenBy(w => w.count)
                .ThenBy(w => w.material_type)
            var fromDate = UtcDateStart(from?.ToDateTime(TimeOnly.MinValue) ?? DateTime.UtcNow.AddDays(-1));
            var toDateExclusive = UtcDateEndExclusive(to?.ToDateTime(TimeOnly.MinValue) ?? DateTime.UtcNow);
            var data = _ppc.LoomProductions
                .Where(l => l.productiondate != null &&
                            l.productiondate.Value >= fromDate &&
                            l.productiondate.Value < toDateExclusive)
                .OrderByDescending(l => l.productiondate)
                .ToList();

            return Ok(data);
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
                return Ok(GetGlmChartData());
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
                return Ok(GetGsmChartData());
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
                return Ok(GetCountChartData());
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }

        private List<DashboardYarnRequirementRow> GetDashboardYarnRequirementsData()
        {
            var advices = _ppc.AdvicesFull.ToList();
            return _ppc.YarnRequirements
                .ToList()
                .Join(
                    advices,
                    yr => new { yr.orderdate, yr.orderno, yr.sortno },
                    adv => new { orderdate = adv.advicedate, orderno = adv.adviceno, adv.sortno },
                    (yr, adv) => new
                    {
                        Count = adv.warp_count_1,
                        Material = adv.warp_yarn_type_1,
                        Quantity = ToDouble(yr.req_bal_warp_yarn_qty_count1)
                    })
                .Where(x => x.Quantity > 0)
                .GroupBy(x => new { x.Count, x.Material })
                .Select(g => new DashboardYarnRequirementRow(
                    g.Key.Count,
                    g.Key.Material,
                    Math.Round(g.Sum(x => x.Quantity), 2).ToString("0.##")))
                .OrderBy(x => x.count)
                .ToList();
        }

        private object GetReedSpacePercentageData()
        {
            var fromDate = UtcDateStart(DateTime.UtcNow.AddDays(-1));
            var toDateExclusive = fromDate.AddDays(1);

            var query = _ppc.LoomStatus
                .Where(l => l.productiondate != null &&
                            l.productiondate.Value >= fromDate &&
                            l.productiondate.Value < toDateExclusive);

            if (!query.Any())
            {
                var latest = LatestLoomStatusDate();
                if (latest != null)
                {
                    var latestStart = UtcDateStart(latest.Value.ToDateTime(TimeOnly.MinValue));
                    var latestEndExclusive = latestStart.AddDays(1);
                    query = _ppc.LoomStatus
                        .Where(l => l.productiondate != null &&
                                    l.productiondate.Value >= latestStart &&
                                    l.productiondate.Value < latestEndExclusive);
                }
            }

            var grouped = query
                .GroupBy(l => l.sort)
                .Select(g => new
                {
                    SortNo = g.Key,
                    LoomCount = g.Select(x => x.loom).Distinct().Count()
                })
                .ToList();

            var sortNos = grouped.Select(g => g.SortNo).Distinct().ToList();
            var advices = _ppc.AdvicesFull.Where(a => sortNos.Contains(a.sortno)).ToList();
            var subSorts = _ppc.SubSort.Where(s => sortNos.Contains(s.sortno)).ToList();
            var sortMasters = _ppc.SortMaster.Where(s => sortNos.Contains(s.sort_no)).ToList();

            var result = grouped.Select(item =>
            {
                var advice = advices.FirstOrDefault(a => a.sortno == item.SortNo);
                var subSort = subSorts.FirstOrDefault(s => s.sortno == item.SortNo);
                var sortMaster = sortMasters.FirstOrDefault(s => s.sort_no == item.SortNo);
                return new
                {
                    item.SortNo,
                    item.LoomCount,
                    ReedSpace = advice?.loomreedspace ?? subSort?.loomreedspace ?? sortMaster?.reed_space ?? "0"
                };
            }).ToList();

            var total = result.Sum(x => x.LoomCount);
            double Pct(int count) => total > 0 ? Math.Round((double)count / total * 100, 2) : 0;
            double Parse(string? s) => double.TryParse(s, out var value) ? value : 0;

            return new
            {
                lessThan65 = Pct(result.Where(x => Parse(x.ReedSpace) < 65).Sum(x => x.LoomCount)),
                from65to67 = Pct(result.Where(x => { var value = Parse(x.ReedSpace); return value >= 65 && value < 67; }).Sum(x => x.LoomCount)),
                from67to75 = Pct(result.Where(x => { var value = Parse(x.ReedSpace); return value >= 67 && value < 75; }).Sum(x => x.LoomCount)),
                greaterThanOrEqual75 = Pct(result.Where(x => Parse(x.ReedSpace) >= 75).Sum(x => x.LoomCount))
            };
        }

        private object? GetDailyReportData()
        {
            var fromDate = UtcDateStart(DateTime.UtcNow.AddDays(-1));
            var toDateExclusive = fromDate.AddDays(1);

            var data = _ppc.DailyReport
                .Where(d => (d.ddate != null || d.gendate != null) &&
                            (d.ddate ?? d.gendate)!.Value >= fromDate &&
                            (d.ddate ?? d.gendate)!.Value < toDateExclusive)
                .OrderByDescending(d => d.ddate ?? d.gendate)
                .ToList();

            if (data.Count == 0)
            {
                var latest = LatestDailyReportDate();
                if (latest != null)
                {
                    var latestStart = UtcDateStart(latest.Value.ToDateTime(TimeOnly.MinValue));
                    var latestEndExclusive = latestStart.AddDays(1);
                    data = _ppc.DailyReport
                        .Where(d => (d.ddate != null || d.gendate != null) &&
                                    (d.ddate ?? d.gendate)!.Value >= latestStart &&
                                    (d.ddate ?? d.gendate)!.Value < latestEndExclusive)
                        .OrderByDescending(d => d.ddate ?? d.gendate)
                        .ToList();
                }
            }

            return data.FirstOrDefault();
        }

        private object GetGlmChartData()
        {
            var targetDate = LatestLoomStatusDate() ?? DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1));
            var targetDateStart = UtcDateStart(targetDate.ToDateTime(TimeOnly.MinValue));
            var targetDateEndExclusive = targetDateStart.AddDays(1);
            var grouped = _ppc.LoomStatus
                .Where(l => l.productiondate != null &&
                            l.productiondate.Value >= targetDateStart &&
                            l.productiondate.Value < targetDateEndExclusive)
                .GroupBy(l => l.sort)
                .Select(g => new
                {
                    SortNo = g.Key,
                    LoomCount = g.Select(x => x.loom).Distinct().Count()
                })
                .ToList();

            var totals = grouped
                .Select(g =>
                {
                    var glm = CalculateGlm(GetFabricSpec(g.SortNo));
                    return new
                    {
                        g.LoomCount,
                        Warp = glm.warp * g.LoomCount,
                        Weft = glm.weft * g.LoomCount
                    };
                })
                .ToList();

            var loomTotal = totals.Sum(x => x.LoomCount);
            var avgWarp = loomTotal > 0 ? totals.Sum(x => x.Warp) / loomTotal : 0;
            var avgWeft = loomTotal > 0 ? totals.Sum(x => x.Weft) / loomTotal : 0;

            return ChartResponse(
                new[] { "Avg Warp GLM", "Avg Weft GLM", "Avg GLM" },
                new double[] { avgWarp, avgWeft, avgWarp + avgWeft });
        }

        private object GetGsmChartData()
        {
            var targetDate = LatestLoomStatusDate() ?? DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1));
            var targetDateStart = UtcDateStart(targetDate.ToDateTime(TimeOnly.MinValue));
            var targetDateEndExclusive = targetDateStart.AddDays(1);
            var grouped = _ppc.LoomStatus
                .Where(l => l.productiondate != null &&
                            l.productiondate.Value >= targetDateStart &&
                            l.productiondate.Value < targetDateEndExclusive)
                .GroupBy(l => l.sort)
                .Select(g => new
                {
                    SortNo = g.Key,
                    LoomCount = g.Select(x => x.loom).Distinct().Count()
                })
                .ToList();

            var totals = grouped
                .Select(g =>
                {
                    var gsm = CalculateGsm(GetFabricSpec(g.SortNo));
                    return new
                    {
                        g.LoomCount,
                        Warp = gsm.warp * g.LoomCount,
                        Weft = gsm.weft * g.LoomCount
                    };
                })
                .ToList();

            var loomTotal = totals.Sum(x => x.LoomCount);
            var avgWarp = loomTotal > 0 ? totals.Sum(x => x.Warp) / loomTotal : 0;
            var avgWeft = loomTotal > 0 ? totals.Sum(x => x.Weft) / loomTotal : 0;

            return ChartResponse(
                new[] { "Avg Warp GSM", "Avg Weft GSM", "Avg GSM" },
                new double[] { avgWarp, avgWeft, avgWarp + avgWeft });
        }

        private object GetCountChartData()
        {
            var targetDate = LatestLoomProductionDate() ?? DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1));
            var targetDateStart = UtcDateStart(targetDate.ToDateTime(TimeOnly.MinValue));
            var targetDateEndExclusive = targetDateStart.AddDays(1);
            var grouped = _ppc.LoomProductions
                .Where(l => l.productiondate != null &&
                            l.productiondate.Value >= targetDateStart &&
                            l.productiondate.Value < targetDateEndExclusive)
                .GroupBy(l => l.sort)
                .Select(g => new
                {
                    SortNo = g.Key,
                    TotalProductionMtr = g.Sum(x => x.productionmtr ?? 0)
                })
                .ToList();

            var totals = grouped
                .Select(g =>
                {
                    var spec = GetFabricSpec(g.SortNo);
                    var glm = CalculateGlmParts(spec);
                    var warpCount1 = YarnCountValue(spec?.WarpCount1, spec?.WarpYarnType1);
                    var warpCount2 = HasValue(spec?.Epi2) ? YarnCountValue(spec?.WarpCount2, spec?.WarpYarnType2) : 0;
                    var weftCount1 = YarnCountValue(spec?.WeftCount1, spec?.WeftYarnType1);
                    var weftCount2 = HasValue(spec?.Pick2) ? YarnCountValue(spec?.WeftCount2, spec?.WeftYarnType2) : 0;
                    var weftCount3 = HasValue(spec?.Pick3) ? YarnCountValue(spec?.WeftCount3, spec?.WeftYarnType3) : 0;

                    var warp1Consumption = Math.Round(glm.warp1 * g.TotalProductionMtr);
                    var warp2Consumption = Math.Round(glm.warp2 * g.TotalProductionMtr);
                    var weft1Consumption = Math.Round(glm.weft1 * g.TotalProductionMtr);
                    var weft2Consumption = Math.Round(glm.weft2 * g.TotalProductionMtr);
                    var weft3Consumption = Math.Round(glm.weft3 * g.TotalProductionMtr);
                    var warpTotal = warp1Consumption + warp2Consumption;
                    var finalWarpTotal = (warpCount1 * warp1Consumption) + (warpCount2 * warp2Consumption);
                    var weftTotal = weft1Consumption + weft2Consumption + weft3Consumption;
                    var finalWeftTotal = (weftCount1 * weft1Consumption) + (weftCount2 * weft2Consumption) + (weftCount3 * weft3Consumption);

                    return new
                    {
                        WarpTotal = warpTotal,
                        FinalWarpTotal = finalWarpTotal,
                        WeftTotal = weftTotal,
                        FinalWeftTotal = finalWeftTotal
                    };
                })
                .ToList();

            var warpTotal = totals.Sum(x => x.WarpTotal);
            var weftTotal = totals.Sum(x => x.WeftTotal);
            var avgWarp = warpTotal > 0 ? totals.Sum(x => x.FinalWarpTotal) / warpTotal : 0;
            var avgWeft = weftTotal > 0 ? totals.Sum(x => x.FinalWeftTotal) / weftTotal : 0;
            var avgCount = (warpTotal + weftTotal) > 0
                ? (totals.Sum(x => x.FinalWarpTotal) + totals.Sum(x => x.FinalWeftTotal)) / (warpTotal + weftTotal)
                : 0;

            return ChartResponse(
                new[] { "Avg Warp Count", "Avg Weft Count", "Avg Count" },
                new double[] { avgWarp, avgWeft, avgCount });
        }

        [HttpGet("debug/fabric-spec")]
        public IActionResult DebugFabricSpec([FromQuery] string sortNo)
        {
            var spec = GetFabricSpec(sortNo);
            var glmParts = CalculateGlmParts(spec);
            var gsm = CalculateGsm(spec);

            return Ok(new
            {
                sortNo,
                spec,
                resolvedCounts = new
                {
                    warp1 = YarnCountValue(spec?.WarpCount1, spec?.WarpYarnType1),
                    warp2 = YarnCountValue(spec?.WarpCount2, spec?.WarpYarnType2),
                    weft1 = YarnCountValue(spec?.WeftCount1, spec?.WeftYarnType1),
                    weft2 = YarnCountValue(spec?.WeftCount2, spec?.WeftYarnType2),
                    weft3 = YarnCountValue(spec?.WeftCount3, spec?.WeftYarnType3)
                },
                glmParts,
                gsm
            });
        }
    }
}
