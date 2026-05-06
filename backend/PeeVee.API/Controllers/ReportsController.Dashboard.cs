using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.DTOs;
using PeeVee.API.Models.Domain;
using System;
using System.Linq;
using System.Threading.Tasks;
using PeeVee.API.Repositories;
using PeeVee.API.Repositories.Specifications;
using PeeVee.API.Specifications;

namespace PeeVee.API.Controllers
{
    public partial class ReportsController : ControllerBase
    {
        // ─────────────────────────────────────────────
        //  DASHBOARD ENDPOINT
        // ─────────────────────────────────────────────
        [HttpGet("dashboard")]
        [PeeVee.API.Attributes.PagePermission("Dashboard")]
        public async Task<ActionResult<DashboardStatsDto>> GetDashboardStats(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate)
        {
            try
            {
                var today = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
                var queryStart = startDate ?? today;
                var queryEnd = endDate ?? today;

                var monthStart = new DateOnly(queryEnd.Year, queryEnd.Month, 1);
                
                // For trend: If single day, show last 7 days. If range, show the range (capped at 31 days).
                var trendDaysCount = (queryEnd.ToDateTime(TimeOnly.MinValue) - queryStart.ToDateTime(TimeOnly.MinValue)).Days + 1;
                var trendStart = trendDaysCount <= 1 ? queryEnd.AddDays(-6) : queryStart;
                var trendEnd = queryEnd;

                // 1. Fetch Raw Data
                var rangeDataQuery = _context.DailyProduction.AsNoTracking()
                    .Where(p => p.ProductionDate >= queryStart && p.ProductionDate <= queryEnd);
                
                if (!string.IsNullOrEmpty(shift) && shift != "All")
                    rangeDataQuery = rangeDataQuery.Where(p => p.ShiftName == shift);

                var mtdDataQuery = _context.DailyProduction.AsNoTracking()
                    .Where(p => p.ProductionDate >= monthStart && p.ProductionDate <= queryEnd);

                if (!string.IsNullOrEmpty(shift) && shift != "All")
                    mtdDataQuery = mtdDataQuery.Where(p => p.ShiftName == shift);

                var trendDataQuery = _context.DailyProduction.AsNoTracking()
                    .Where(p => p.ProductionDate >= trendStart && p.ProductionDate <= trendEnd);
                
                if (!string.IsNullOrEmpty(shift) && shift != "All")
                    trendDataQuery = trendDataQuery.Where(p => p.ShiftName == shift);

                // Execute queries
                var rangeData = await rangeDataQuery.ToListAsync();
                var mtdData = await mtdDataQuery.ToListAsync();
                var trendDataRaw = await trendDataQuery.ToListAsync();

                var groups = await _context.LoomGroups.ToListAsync();
                var sorts = await _context.SortMaster.AsNoTracking().ToListAsync();
                var sortTotalsCache = sorts.Where(s => !string.IsNullOrEmpty(s.SortNo))
                                        .GroupBy(s => s.SortNo)
                                        .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

                // Fetch historical snapshots for the period to ensure calculation accuracy
                var snapshotQuery = _context.SortAssignmentSnapshots.AsNoTracking()
                    .Where(s => s.ProductionDate >= trendStart && s.ProductionDate <= queryEnd);
                var allSnapshots = await snapshotQuery.ToListAsync();
                
                var snapPickLookup = new Dictionary<(DateOnly, string, string), double>();
                foreach (var snap in allSnapshots)
                {
                    snapPickLookup[(snap.ProductionDate, snap.ShiftName, snap.LoomNo)] = 
                        (double)((snap.PicksInch1 ?? 0) + (snap.PicksInch2 ?? 0) + (snap.PicksInch3 ?? 0));
                }

                var detentionReasonsDict = await _context.DetentionReasons.Where(r => r.IsActive).ToDictionaryAsync(r => r.Id, r => r);
                
                // Fetch all MajorDetentions for MTD range once to avoid multiple queries
                var mtdMajDet = await _context.MajorDetentionEntries.AsNoTracking()
                    .Where(d => d.Date >= monthStart && d.Date <= queryEnd)
                    .ToListAsync();

                var formulaNames = new[] { "CalculatedProduction", "Efficiency", "LossEfficiency", "TotalEfficiency", "AvgPPI", "AvgEPI" };
                var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, queryEnd);
                var calcProdFormula = formulaMap["CalculatedProduction"];
                var effFormula = formulaMap["Efficiency"];
                var lossEffFormula = formulaMap["LossEfficiency"];
                var totalEffFormula = formulaMap["TotalEfficiency"];

                // 3. Calculation Helper (Matches Group-wise logic)
                (decimal Efficiency, decimal Production, int RunningLooms) CalculateMetrics(List<DailyProduction> data, List<MajorDetentionEntry> detData, DateOnly targetDate, string? targetShift = null)
                {
                    decimal totalWeightedEff = 0;
                    decimal totalProd = 0;
                    int totalLooms = 0;

                    var shiftsToProcess = string.IsNullOrEmpty(targetShift) || targetShift == "All" ? new[] { "A", "B", "C" } : new[] { targetShift };
                    var dayMajDet = detData.Where(d => d.Date == targetDate).ToList();

                    foreach (var group in groups)
                    {
                        var groupLoomNos = ParseLoomRanges(group.LoomRanges);
                        foreach (var s in shiftsToProcess)
                        {
                            var sData = data.Where(p => p.ProductionDate == targetDate && p.ShiftName == s && int.TryParse(p.LoomNo, out int lNo) && groupLoomNos.Contains(lNo) && (p.ProductionMeters ?? 0) > 0).ToList();
                            if (!sData.Any()) continue;

                            var actual = sData.Sum(p => p.ProductionMeters ?? 0);
                            var rawRPM = sData.Average(p => (double)(p.RPM ?? 0));
                            
                            // Use PPI/EPI from snapshot if available, then record, else from SortMaster
                            double rawPick = 0.0;
                            var pickSum = 0.0;
                            var pickCnt = 0;

                            foreach (var p in sData)
                            {
                                if (snapPickLookup.TryGetValue((p.ProductionDate, p.ShiftName, p.LoomNo), out var sp))
                                {
                                    pickSum += sp;
                                    pickCnt++;
                                }
                                else if (p.PPI.HasValue && p.PPI.Value > 0)
                                {
                                    pickSum += (double)p.PPI.Value;
                                    pickCnt++;
                                }
                                else if (!string.IsNullOrEmpty(p.SortNo) && sortTotalsCache.TryGetValue(p.SortNo, out var sm))
                                {
                                    pickSum += (double)((sm.PicksInch1 ?? 0) + (sm.PicksInch2 ?? 0) + (sm.PicksInch3 ?? 0));
                                    pickCnt++;
                                }
                            }
                            rawPick = pickCnt > 0 ? pickSum / pickCnt : 0.0;

                            double dayCalcProd = 0;
                            if (calcProdFormula != null && rawRPM > 0 && rawPick > 1.25 && sData.Count > 0)
                                dayCalcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> { { "AvgRPM", rawRPM }, { "LoomCount", sData.Count }, { "AvgPPI", rawPick } });

                            var dayEff = (effFormula != null && dayCalcProd > 0)
                                ? (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> { { "Production", (double)actual }, { "CalculatedProduction", dayCalcProd } })
                                : 0m;

                            var detMins = dayMajDet.Where(d => d.GroupId == group.GroupId && d.Shift == s && detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal).Sum(d => d.Minutes);
                            var loss = (lossEffFormula != null && detMins > 0) ? (decimal)_formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double> { { "Minutes", (double)detMins } }) : 0m;
                            var totalEff = (totalEffFormula != null) ? (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double> { { "Efficiency", (double)dayEff }, { "LossEfficiency", (double)loss } }) : dayEff + loss;

                            totalWeightedEff += sData.Count * totalEff;
                            totalProd += (decimal)actual;
                            totalLooms += sData.Count;
                        }
                    }

                    return (totalLooms > 0 ? totalWeightedEff / totalLooms : 0, totalProd, totalLooms);
                }

                // 4. Calculate MTD and Range Aggregates
                var mtdDates = mtdData.Select(p => p.ProductionDate).Distinct().OrderBy(d => d).ToList();
                var rangeDates = rangeData.Select(p => p.ProductionDate).Distinct().OrderBy(d => d).ToList();
                
                // Shift Performance (Range and MTD)
                var shiftPerformance = new List<ShiftPerformanceDto>();
                var shifts = new[] { "A", "B", "C" };
                
                foreach (var s in shifts)
                {
                    decimal rangeWeightedSum = 0;
                    int rangeLooms = 0;
                    decimal rangeProd = 0;

                    decimal mtdWeightedSum = 0;
                    int mtdLooms = 0;
                    decimal mtdProd = 0;

                    foreach (var d in mtdDates)
                    {
                        var res = CalculateMetrics(mtdData, mtdMajDet, d, s);
                        mtdWeightedSum += res.RunningLooms * res.Efficiency;
                        mtdLooms += res.RunningLooms;
                        mtdProd += res.Production;

                        if (rangeDates.Contains(d))
                        {
                            rangeWeightedSum += res.RunningLooms * res.Efficiency;
                            rangeLooms += res.RunningLooms;
                            rangeProd += res.Production;
                        }
                    }

                    shiftPerformance.Add(new ShiftPerformanceDto
                    {
                        Shift = s,
                        TodayProduction = rangeProd,
                        TodayEfficiency = rangeLooms > 0 ? Math.Round(rangeWeightedSum / rangeLooms, 2) : 0,
                        MtdProduction = mtdProd,
                        MtdEfficiency = mtdLooms > 0 ? Math.Round(mtdWeightedSum / mtdLooms, 2) : 0,
                        Trend = (rangeLooms > 0 && mtdLooms > 0) ? (rangeWeightedSum / rangeLooms > mtdWeightedSum / mtdLooms ? "up" : "down") : "stable"
                    });
                }

                // Global Metrics
                var rangeGlobalProd = shiftPerformance.Sum(s => s.TodayProduction);
                var rangeGlobalEff = shiftPerformance.Any(s => s.TodayProduction > 0) ? shiftPerformance.Where(s => s.TodayProduction > 0).Average(s => s.TodayEfficiency) : 0;
                var rangeActiveLooms = rangeData.Select(p => p.LoomNo).Distinct().Count();

                // 5. Trend Data Calculation
                var trendDtos = new List<TrendDataDto>();
                var trendDates = trendDataRaw.Select(p => p.ProductionDate).Distinct().OrderBy(d => d).ToList();
                foreach (var d in trendDates)
                {
                    var res = CalculateMetrics(trendDataRaw, mtdMajDet, d, shift);
                    trendDtos.Add(new TrendDataDto
                    {
                        Date = d.ToString("dd MMM"),
                        Production = res.Production,
                        Efficiency = Math.Round(res.Efficiency, 1)
                    });
                }

                // 6. Detentions (Calculated from MajorDetentionEntries table as requested)
                var rangeMajDet = mtdMajDet.Where(d => d.Date >= queryStart && d.Date <= queryEnd).ToList();
                if (!string.IsNullOrEmpty(shift) && shift != "All")
                    rangeMajDet = rangeMajDet.Where(d => d.Shift == shift).ToList();

                var totalMajDetMins = rangeMajDet
                    .Where(d => detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal)
                    .Sum(d => d.Minutes);

                var totalDetentionHours = Math.Round((decimal)totalMajDetMins / 60.0m, 1);

                // Group-wise Major Detentions breakdown
                var majorDetentionList = rangeMajDet
                    .GroupBy(d => d.DetentionReasonId)
                    .Select(g => new MajorDetentionDto
                    {
                        Type = detentionReasonsDict.TryGetValue(g.Key, out var reason) ? reason.ReasonName : "Other",
                        Today = (decimal)g.Sum(d => d.Minutes),
                        UpToDate = (decimal)mtdMajDet.Where(d => d.DetentionReasonId == g.Key).Sum(d => d.Minutes),
                        AffectedLooms = g.Select(d => d.GroupId).Distinct()
                                         .Sum(gid => {
                                             var grp = groups.FirstOrDefault(gr => gr.GroupId == gid);
                                             return grp != null ? ParseLoomRanges(grp.LoomRanges).Count : 0;
                                         })
                    })
                    .OrderByDescending(d => d.Today)
                    .Take(10)
                    .ToList();

                // 7. New KPI Metrics
                // Avg RPM — weighted avg from range production records with production > 0
                var rpmRecords = rangeData.Where(p => (p.RPM ?? 0) > 0).ToList();
                var avgRPM = rpmRecords.Any() ? Math.Round((decimal)rpmRecords.Average(p => (double)(p.RPM ?? 0)), 1) : 0m;

                // Avg EPI & Avg PPI — from snapshots first, fallback to DailyProduction record
                var epiValues = new List<double>();
                var ppiValues = new List<double>();
                foreach (var p in rangeData.Where(r => (r.ProductionMeters ?? 0) > 0))
                {
                    if (snapPickLookup.TryGetValue((p.ProductionDate, p.ShiftName, p.LoomNo), out var snapPick))
                        ppiValues.Add(snapPick > 0 ? snapPick : 0);
                    else if (p.PPI.HasValue && p.PPI.Value > 0)
                        ppiValues.Add((double)p.PPI.Value);

                    if (p.EPI.HasValue && p.EPI.Value > 0)
                        epiValues.Add((double)p.EPI.Value);
                }
                var avgEPI = epiValues.Any() ? Math.Round((decimal)epiValues.Average(), 1) : 0m;
                var avgPPI = ppiValues.Any() ? Math.Round((decimal)ppiValues.Average(), 1) : 0m;

                // No. of Sorts — distinct sort numbers in range
                var activeSortNos = rangeData
                    .Where(p => !string.IsNullOrEmpty(p.SortNo))
                    .Select(p => p.SortNo!)
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);
                var noOfSorts = activeSortNos.Count;

                // No. of Wefts — distinct non-empty WeftCount1 from SortMaster for active sorts
                var activeSorts = sorts.Where(s => activeSortNos.Contains(s.SortNo)).ToList();
                var noOfWefts = activeSorts
                    .Where(s => !string.IsNullOrEmpty(s.WeftCount1))
                    .Select(s => s.WeftCount1!)
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .Count();

                // Avg Reed Space — from SortMaster.ReedSpace for active sorts, parsed as decimal
                var reedSpaceValues = activeSorts
                    .Where(s => !string.IsNullOrEmpty(s.ReedSpace))
                    .Select(s => {
                        var clean = new string(s.ReedSpace!.Where(c => char.IsDigit(c) || c == '.').ToArray());
                        return decimal.TryParse(clean, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var v) ? v : (decimal?)null;
                    })
                    .Where(v => v.HasValue && v.Value > 0)
                    .Select(v => v!.Value)
                    .ToList();
                var avgReedSpace = reedSpaceValues.Any() ? Math.Round(reedSpaceValues.Average(), 1) : 0m;

                // 8. Date-wise Summary — per date production & efficiency from trendDtos
                var dateWiseSummary = trendDtos.Select(t => new DateWiseSummaryDto
                {
                    Date = t.Date,
                    Production = t.Production,
                    Efficiency = t.Efficiency,
                    ActiveLooms = rangeData
                        .Where(p => p.ProductionDate.ToString("dd MMM") == t.Date)
                        .Select(p => p.LoomNo).Distinct().Count()
                }).ToList();

                // 9. Month-wise Summary — group trend dates by month
                var monthWiseSummary = trendDtos
                    .GroupBy(t => {
                        // Parse "dd MMM" format to get the month
                        if (DateTime.TryParseExact(t.Date + $" {queryEnd.Year}", "dd MMM yyyy",
                            System.Globalization.CultureInfo.InvariantCulture,
                            System.Globalization.DateTimeStyles.None, out var dt))
                            return dt.ToString("MMM yyyy");
                        return t.Date;
                    })
                    .Select(g => new MonthWiseSummaryDto
                    {
                        Month = g.Key,
                        Production = Math.Round(g.Sum(t => t.Production), 1),
                        Efficiency = g.Any() ? Math.Round(g.Average(t => t.Efficiency), 1) : 0m,
                        ActiveLooms = rangeData
                            .Where(p => p.ProductionDate.ToString("MMM yyyy") == g.Key)
                            .Select(p => p.LoomNo).Distinct().Count()
                    })
                    .ToList();

                return Ok(new DashboardStatsDto
                {
                    TodayProduction = Math.Round(rangeGlobalProd, 1),
                    TodayEfficiency = Math.Round(rangeGlobalEff, 2),
                    ActiveLooms = rangeActiveLooms,
                    TotalDetention = totalDetentionHours,
                    AvgEPI = avgEPI,
                    AvgPPI = avgPPI,
                    AvgRPM = avgRPM,
                    NoOfSorts = noOfSorts,
                    NoOfWefts = noOfWefts,
                    AvgReedSpace = avgReedSpace,
                    ShiftPerformance = shiftPerformance,
                    ProductionTrend = trendDtos,
                    MajorDetentions = majorDetentionList.OrderByDescending(d => d.Today).ToList(),
                    DateWiseSummary = dateWiseSummary,
                    MonthWiseSummary = monthWiseSummary
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Dashboard Error: {ex.Message}\n{ex.StackTrace}");
                return StatusCode(500, ex.Message);
            }
        }

        // ─────────────────────────────────────────────
        //  DASHBOARD V2 ENDPOINT (New frontend KPIs)
        // ─────────────────────────────────────────────
        [HttpGet("dashboard/v2")]
        [PeeVee.API.Attributes.PagePermission("Dashboard")]
        public async Task<ActionResult<DashboardResponseDto>> GetDashboardStatsV2(
            [FromQuery] DateTime dateFrom,
            [FromQuery] DateTime dateTo,
            [FromQuery] string? shifts)
        {
            try
            {
                var dFrom = DateOnly.FromDateTime(dateFrom);
                var dTo = DateOnly.FromDateTime(dateTo);
                
                var shiftList = string.IsNullOrEmpty(shifts) 
                    ? new List<string>() 
                    : shifts.Split(',', StringSplitOptions.RemoveEmptyEntries).Select(s => s.Trim()).ToList();

                var query = _context.DailyProduction.AsNoTracking()
                    .Where(p => p.ProductionDate >= dFrom && p.ProductionDate <= dTo);

                if (shiftList.Any())
                {
                    query = query.Where(p => shiftList.Contains(p.ShiftName));
                }

                // Execute query and do aggregations in memory since SQLite/Postgres EF translations for all these Math/Average might be complex
                var prodData = await query.ToListAsync();

                if (!prodData.Any())
                {
                    return Ok(new DashboardResponseDto());
                }

                var sortNos = prodData.Where(p => !string.IsNullOrEmpty(p.SortNo)).Select(p => p.SortNo!).Distinct().ToList();
                var sorts = new List<SortMaster>();
                if (sortNos.Any())
                {
                    sorts = await _context.SortMaster.AsNoTracking()
                        .Where(s => sortNos.Contains(s.SortNo))
                        .ToListAsync();
                }

                decimal? ParseDecimalSafe(string? val)
                {
                    if (decimal.TryParse(val, out var d)) return d;
                    return null;
                }

                var kpi = new DashboardKpiDto
                {
                    AvgGLM = prodData.Any(p => p.ProductionMeters.HasValue) ? prodData.Average(p => p.ProductionMeters) : null,
                    AvgEPI = prodData.Any(p => p.EPI.HasValue) ? prodData.Average(p => p.EPI) : null,
                    AvgPPI = prodData.Any(p => p.PPI.HasValue) ? prodData.Average(p => p.PPI) : null,
                    AvgRPM = prodData.Any(p => p.RPM.HasValue) ? (decimal?)prodData.Average(p => (double?)p.RPM) : null,
                    NoOfSorts = sortNos.Count,
                    // TODO: map to correct column for WarpWaste
                    WarpWaste = null,
                    // TODO: map to correct column for WeftWaste
                    WeftWaste = null,
                    // TODO: map to correct column for NoOfWefts (using distinct WeftCount1 as fallback if needed, but per prompt count distinct wefts. If no dedicated weft table, count distinct WeftCount1 in SortMaster)
                    NoOfWefts = sorts.Select(s => s.WeftCount1).Where(w => !string.IsNullOrEmpty(w)).Distinct().Count(),
                    AvgGSM = sorts.Any(s => s.UnsizedGsm.HasValue) ? sorts.Average(s => s.UnsizedGsm) : null,
                    AvgCount = sorts.Select(s => ParseDecimalSafe(s.WarpCount1)).Any(v => v.HasValue) 
                                ? sorts.Select(s => ParseDecimalSafe(s.WarpCount1)).Where(v => v.HasValue).Average() : null,
                    AvgReedSpace = sorts.Select(s => ParseDecimalSafe(s.ReedSpace)).Any(v => v.HasValue) 
                                ? sorts.Select(s => ParseDecimalSafe(s.ReedSpace)).Where(v => v.HasValue).Average() : null
                };

                var shiftSummary = prodData.GroupBy(p => p.ShiftName).Select(g => new DashboardShiftSummaryDto
                {
                    ShiftName = g.Key,
                    AvgGLM = g.Any(p => p.ProductionMeters.HasValue) ? g.Average(p => p.ProductionMeters) : null,
                    Efficiency = g.Any(p => p.Efficiency.HasValue) ? g.Average(p => p.Efficiency) : null,
                    RPM = g.Any(p => p.RPM.HasValue) ? (decimal?)g.Average(p => (double?)p.RPM) : null,
                    WarpWaste = null, // TODO: map to correct column
                    WeftWaste = null  // TODO: map to correct column
                }).OrderBy(s => s.ShiftName).ToList();

                var dateSummary = prodData.GroupBy(p => p.ProductionDate).Select(g => new DateSummaryDto
                {
                    Date = g.Key.ToString("yyyy-MM-dd"),
                    AvgGLM = g.Any(p => p.ProductionMeters.HasValue) ? g.Average(p => p.ProductionMeters) : null,
                    Efficiency = g.Any(p => p.Efficiency.HasValue) ? g.Average(p => p.Efficiency) : null,
                    RPM = g.Any(p => p.RPM.HasValue) ? (decimal?)g.Average(p => (double?)p.RPM) : null,
                    WarpWaste = null, // TODO: map to correct column
                    WeftWaste = null  // TODO: map to correct column
                }).OrderBy(d => d.Date).ToList();

                var monthSummary = prodData.GroupBy(p => new { p.ProductionDate.Year, p.ProductionDate.Month }).Select(g => new MonthSummaryDto
                {
                    Month = $"{g.Key.Year}-{g.Key.Month:D2}",
                    AvgGLM = g.Any(p => p.ProductionMeters.HasValue) ? g.Average(p => p.ProductionMeters) : null,
                    Efficiency = g.Any(p => p.Efficiency.HasValue) ? g.Average(p => p.Efficiency) : null,
                    RPM = g.Any(p => p.RPM.HasValue) ? (decimal?)g.Average(p => (double?)p.RPM) : null,
                    WarpWaste = null, // TODO: map to correct column
                    WeftWaste = null  // TODO: map to correct column
                }).OrderBy(m => m.Month).ToList();

                return Ok(new DashboardResponseDto
                {
                    KPIs = kpi,
                    ShiftSummary = shiftSummary,
                    DateSummary = dateSummary,
                    MonthSummary = monthSummary
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Dashboard V2 Error: {ex.Message}\n{ex.StackTrace}");
                return StatusCode(500, ex.Message);
            }
        }
    }
}
