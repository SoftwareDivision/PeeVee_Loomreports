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
            [FromQuery] string? shift)
        {
            var today = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var monthStart = new DateOnly(today.Year, today.Month, 1);
            var sevenDaysAgo = today.AddDays(-6); // Include today = 7 days

            // 1. Today's Stats
            var todayDataQuery = _context.DailyProduction.AsNoTracking()
                .Where(p => p.ProductionDate == today);
            
            if (!string.IsNullOrEmpty(shift))
                todayDataQuery = todayDataQuery.Where(p => p.ShiftName == shift);

            var mtdDataQuery = _context.DailyProduction.AsNoTracking()
                .Where(p => p.ProductionDate >= monthStart && p.ProductionDate <= today);

            if (!string.IsNullOrEmpty(shift))
                mtdDataQuery = mtdDataQuery.Where(p => p.ShiftName == shift);

            // 3. Trend Data (Last 7 Days)
            var trendQuery = _context.DailyProduction.AsNoTracking()
                .Where(p => p.ProductionDate >= sevenDaysAgo && p.ProductionDate <= today);

            if (!string.IsNullOrEmpty(shift))
                trendQuery = trendQuery.Where(p => p.ShiftName == shift);

            // 4. Trend Data (Last 7 Days) - Calculate Weighted Efficiency per day
            var trendRaw = await trendQuery
                .Where(p => (p.Efficiency ?? 0) > 0)
                .GroupBy(p => p.ProductionDate)
                .Select(g => new
                {
                    Date = g.Key,
                    Production = g.Sum(p => p.ProductionMeters ?? 0),
                    WeightedSumEff = g.Sum(p => p.Efficiency ?? 0),
                    Count = g.Count()
                })
                .OrderBy(x => x.Date)
                .ToListAsync();

            var trendDtos = trendRaw.Select(t => new TrendDataDto
            {
                Date = t.Date.ToString("dd MMM"),
            // Execute queries sequentially due to EF Core concurrency limitations
            List<DailyProduction> todayData = await todayDataQuery.ToListAsync();
            List<DailyProduction> mtdData = await mtdDataQuery.ToListAsync();

            var todayProd = todayData.Sum(p => p.ProductionMeters ?? 0);
            var activeLooms = todayData.Select(p => p.LoomNo).Distinct().Count();

            // Get Sort Masters, Loom Groups, and Major Detentions early for KPI calculation
            var shifts = new[] { "A", "B", "C" };
            var groups = await _context.LoomGroups.ToListAsync();
            var sorts = await _context.SortMaster.AsNoTracking().ToListAsync();
            var sortLookup = sorts.Where(s => !string.IsNullOrEmpty(s.SortNo))
                                .GroupBy(s => s.SortNo)
                                .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

            var detentionReasonsDict = await _context.DetentionReasons
                .Where(r => r.IsActive)
                .ToDictionaryAsync(r => r.Id, r => r);

            var majDetTodayTop = await _context.MajorDetentionEntries
                .Where(d => d.Date == today)
                .ToListAsync();

            // KPI: Total Detention from Major Detentions (mirroring report audit)
            var totalStopMins = majDetTodayTop
                .Where(d => detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal)
                .Sum(d => d.Minutes);
            var totalDetentionHours = totalStopMins / 60.0m;

            // Fetch necessary formulae
            var formulaNames = new[] { "CalculatedProduction", "Efficiency", "LossEfficiency", "TotalEfficiency" };
            var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, today);
            var calcProdFormula = formulaMap["CalculatedProduction"];
            var effFormula = formulaMap["Efficiency"];
            var lossEffFormula = formulaMap["LossEfficiency"];
            var totalEffFormula = formulaMap["TotalEfficiency"];

            // 2. Group Performance Processing (mirroring ReportsController.cs)
            var shiftPerformanceData = new Dictionary<string, (decimal WeightedEffSum, int TotalRunningLooms, decimal ActualProd, decimal ActualMtd)>();
            foreach (var s in shifts) shiftPerformanceData[s] = (0m, 0, 0m, 0m);

            foreach (var group in groups)
            {
                var groupLoomNos = ParseLoomRanges(group.LoomRanges);
                var groupToday = todayData.Where(p => int.TryParse(p.LoomNo, out int lNo) && groupLoomNos.Contains(lNo)).ToList();
                var groupMtd = mtdData.Where(p => int.TryParse(p.LoomNo, out int lNo) && groupLoomNos.Contains(lNo)).ToList();

                foreach (var s in shifts)
                {
                    var sData = groupToday.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();
                    var actualProd = (decimal)sData.Sum(p => p.ProductionMeters ?? 0);
                    
                    var shiftAvgRpm = sData.Any() ? sData.Average(p => (double)(p.RPM ?? 0)) : 0;
                    var shiftTotalPick = sData.Sum(p => p.PPI ?? 0);
                    var loomsWithStatusCount = sData.Count(p => (p.PPI ?? 0) > 0);
                    var shiftPick = loomsWithStatusCount > 0 ? (shiftTotalPick / loomsWithStatusCount) : 0m;

                    var shiftCalcProd = 0.0;
                    if (shiftAvgRpm > 0 && shiftPick > 1.25m && sData.Count > 0)
                    {
                        if (calcProdFormula != null)
                        {
                            shiftCalcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                            {
                                { "AvgRPM", (double)shiftAvgRpm }, { "LoomCount", (double)sData.Count }, { "AvgPPI", (double)shiftPick }
                            });
                        }
                        else
                        {
                            // Standard Fallback: (RPM * Looms * 60 * 12) / (PPI * 39.37)
                            shiftCalcProd = (shiftAvgRpm * sData.Count * 720.0) / ((double)shiftPick * 39.37);
                        }
                    }

                    var eff = 0m;
                    if (shiftCalcProd > 0)
                    {
                        if (effFormula != null)
                            eff = (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> { { "Production", (double)actualProd }, { "CalculatedProduction", shiftCalcProd } });
                        else
                            eff = (decimal)(((double)actualProd / shiftCalcProd) * 100);
                    }
                    
                    var shiftDetentions = majDetTodayTop.Where(d => d.GroupId == group.GroupId && d.Shift == s).ToList();
                    var detMins = shiftDetentions.Where(d => detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal).Sum(d => d.Minutes);
                    
                    var lossEff = 0m;
                    if (lossEffFormula != null && detMins > 0)
                        lossEff = (decimal)_formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double> { { "Minutes", (double)detMins } });

                    var totalEff = eff + lossEff;
                    if (totalEffFormula != null)
                        totalEff = (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double> { { "Efficiency", (double)eff }, { "LossEfficiency", (double)lossEff } });

                    var current = shiftPerformanceData[s];
                    shiftPerformanceData[s] = (
                        current.WeightedEffSum + (sData.Count * totalEff),
                        current.TotalRunningLooms + sData.Count,
                        current.ActualProd + actualProd,
                        current.ActualMtd + (decimal)groupMtd.Where(p => p.ShiftName == s).Sum(p => p.ProductionMeters ?? 0)
                    );
                }
            }

            var shiftPerformance = new List<ShiftPerformanceDto>();
            foreach (var s in shifts)
            {
                var data = shiftPerformanceData[s];
                var sEffToday = data.TotalRunningLooms > 0 ? (data.WeightedEffSum / data.TotalRunningLooms) : 0m;

                // MTD Shift Logic
                var sMtdData = mtdData.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();
                var sMtdActual = sMtdData.Sum(p => p.ProductionMeters ?? 0);
                var sMtdCalcProd = 0.0;
                
                if (calcProdFormula != null) {
                    var mtdGroups = sMtdData.GroupBy(p => p.LoomNo);
                    foreach (var mGrp in mtdGroups) {
                        var avgRpm = mGrp.Average(p => (double)(p.RPM ?? 0));
                        var avgPpi = mGrp.Average(p => (double)(p.PPI ?? 0));
                        if (avgRpm > 0 && avgPpi > 1.25) {
                            sMtdCalcProd += _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> {
                                { "AvgRPM", avgRpm }, { "LoomCount", 1.0 }, { "AvgPPI", avgPpi }
                            }) * mGrp.Count();
                        }
                    }
                }

                var sEffMtd = 0m;
                if (sMtdCalcProd > 0) {
                    if (effFormula != null)
                        sEffMtd = (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> { { "Production", (double)sMtdActual }, { "CalculatedProduction", sMtdCalcProd } });
                    else
                        sEffMtd = (decimal)(((double)sMtdActual / sMtdCalcProd) * 100);
                }

                shiftPerformance.Add(new ShiftPerformanceDto
                {
                    Shift = s,
                    TodayProduction = data.ActualProd,
                    TodayEfficiency = sEffToday,
                    MtdProduction = data.ActualMtd,
                    MtdEfficiency = sEffMtd,
                    Trend = sEffToday >= sEffMtd ? "up" : "down"
                });
            }

            var todayOverallEff = shiftPerformance.Any() ? shiftPerformance.Average(s => s.TodayEfficiency) : 0m;

            // 3. Trends Mapping
            var trendDtos = trendRaw.Select(t => new TrendDataDto
            {
                Date = t.Date.ToString("dd MMM"),
                Production = t.Production,
                Efficiency = t.Count > 0 ? (t.WeightedSumEff / t.Count) : 0
            }).ToList();

            // 4. Major Detentions (Grouped)
            var reasons = new[] { "ReedChange", "Electrical", "Maintenance", "Other" };
            var majorDetEntries = await _context.MajorDetentionEntries
                .Where(m => m.Date >= monthStart && m.Date <= today)
                .ToListAsync();

            var majorDetDtos = new List<MajorDetentionDto>();
            foreach (var r in reasons)
            {
                var rEntries = majorDetEntries.Where(m => m.DetentionType == r).ToList();
                var rTodayVal = rEntries.Where(m => m.Date == today).Sum(m => m.Minutes);
                var rMtdVal = rEntries.Sum(m => m.Minutes);
                
                majorDetDtos.Add(new MajorDetentionDto
                {
                    Type = r,
                    Today = rTodayVal,
                    UpToDate = rMtdVal,
                    AffectedLooms = rEntries.Where(m => m.Date == today).Select(m => m.LoomNo).Distinct().Count()
                });
            }

            return Ok(new DashboardStatsDto
            {
                TodayProduction = todayProd,
                TodayEfficiency = todayOverallEff,
                ActiveLooms = activeLooms,
                TotalDetention = totalDetentionHours,
                ShiftPerformance = shiftPerformance,
                ProductionTrend = trendDtos,
                MajorDetentions = majorDetDtos.OrderByDescending(d => d.Today).ToList()
            });
        }
    }
}
