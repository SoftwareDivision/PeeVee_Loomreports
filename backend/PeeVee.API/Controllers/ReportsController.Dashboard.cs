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
                Production = t.Production,
                Efficiency = t.Count > 0 ? (decimal)Math.Round(t.WeightedSumEff / t.Count, 2) : 0
            }).ToList();

            // 5. Major Detentions (Grouped by Reason columns)
            var todayDetQuery = _context.DetentionData.AsNoTracking()
                .Where(d => d.Date == today);
            
            var mtdDetQuery = _context.DetentionData.AsNoTracking()
                .Where(d => d.Date >= monthStart && d.Date <= today);

            // Execute queries sequentially due to EF Core concurrency limitations
            List<DailyProduction> todayData = await todayDataQuery.ToListAsync();
            List<DailyProduction> mtdData = await mtdDataQuery.ToListAsync();
            var todayDetentions = await todayDetQuery.ToListAsync();
            var mtdDetentions = await mtdDetQuery.ToListAsync();

            var todayProd = todayData.Sum(p => p.ProductionMeters ?? 0);
            var activeLooms = todayData.Select(p => p.LoomNo).Distinct().Count();
            var totalStopMins = todayData.Sum(p => p.StopMinutes ?? 0);
            var totalDetentionHours = Math.Round(totalStopMins / 60.0m, 1);

            // Get Sort Masters and Loom Groups for correct weighted calculation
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

            // Fetch necessary formulae
            var formulaNames = new[] { "CalculatedProduction", "Efficiency", "LossEfficiency", "TotalEfficiency", "AvgPPI", "AvgEPI" };
            var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, today);
            var calcProdFormula = formulaMap["CalculatedProduction"];
            var effFormula = formulaMap["Efficiency"];
            var lossEffFormula = formulaMap["LossEfficiency"];
            var totalEffFormula = formulaMap["TotalEfficiency"];
            var pickFormula = formulaMap["AvgPPI"];
            var epiFormula = formulaMap["AvgEPI"];


            // 2. Pre-calculate Sort Metrics Cache
            var sortTotalsCache = new Dictionary<string, (double Epi, double Pick)>();
            foreach (var s in sorts)
            {
                var pDict = new Dictionary<string, double> {
                    { "EPI", (double)(s.EndsInch1 ?? 0) },
                    { "PPI", (double)((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0)) }
                };
                double evalPick = pickFormula != null ? _formulaService.Evaluate(pickFormula.Expression, pDict) : 0;
                double evalEpi = epiFormula != null ? _formulaService.Evaluate(epiFormula.Expression, pDict) : 0;
                sortTotalsCache[s.SortNo] = (evalEpi, evalPick);
            }

            // 3. MTD Efficiency: Daily Accumulation Loop (Ensures consistency with Group-wise Report)
            var mtdDates = mtdData.Select(p => p.ProductionDate).Distinct().OrderBy(d => d).ToList();
            var shiftMtdWeightedSum = new Dictionary<string, decimal> { { "A", 0m }, { "B", 0m }, { "C", 0m } };
            var shiftMtdRunningLooms = new Dictionary<string, int> { { "A", 0 }, { "B", 0 }, { "C", 0 } };

            foreach (var dayDate in mtdDates)
            {
                var dayProd = mtdData.Where(p => p.ProductionDate == dayDate).ToList();
                var dayMajDet = await _context.MajorDetentionEntries.AsNoTracking().Where(d => d.Date == dayDate).ToListAsync();

                foreach (var group in groups)
                {
                    var groupLoomNos = ParseLoomRanges(group.LoomRanges);
                    foreach (var s in shifts)
                    {
                        var sData = dayProd.Where(p => p.ShiftName == s && int.TryParse(p.LoomNo, out int lNo) && groupLoomNos.Contains(lNo) && (p.ProductionMeters ?? 0) > 0).ToList();
                        if (!sData.Any()) continue;

                        var actualProd = (decimal)sData.Sum(p => p.ProductionMeters ?? 0);
                        var avgRpm = sData.Average(p => (double)(p.RPM ?? 0));
                        var sLoomsWithSort = sData.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortTotalsCache.ContainsKey(p.SortNo)).ToList();
                        
                        decimal totalPick = 0m;
                        foreach (var l in sLoomsWithSort) totalPick += (decimal)sortTotalsCache[l.SortNo!].Pick;
                        var pick = sLoomsWithSort.Any() ? Math.Round(totalPick / sLoomsWithSort.Count, 2) : 0m;

                        double dayCalc = 0;
                        if (calcProdFormula != null && avgRpm > 0 && pick > 1.25m && sData.Count > 0)
                            dayCalc = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> { { "AvgRPM", avgRpm }, { "LoomCount", sData.Count }, { "AvgPPI", (double)pick } });

                        var eff = (effFormula != null && dayCalc > 0)
                            ? (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> { { "Production", (double)actualProd }, { "CalculatedProduction", dayCalc } })
                            : 0m;

                        var detMins = dayMajDet.Where(d => d.GroupId == group.GroupId && d.Shift == s && detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal).Sum(d => d.Minutes);
                        var loss = (lossEffFormula != null && detMins > 0) ? (decimal)_formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double> { { "Minutes", (double)detMins } }) : 0m;
                        var totalEff = (totalEffFormula != null) ? (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double> { { "Efficiency", (double)eff }, { "LossEfficiency", (double)loss } }) : eff + loss;

                        shiftMtdWeightedSum[s] += sData.Count * totalEff;
                        shiftMtdRunningLooms[s] += sData.Count;
                    }
                }
            }

            // 4. Shift Performance Processing (Today's Stats)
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
                    
                    var shiftAvgRpm = sData.Any() ? Math.Round(sData.Average(p => (double)(p.RPM ?? 0)), 2) : 0;
                    var sLoomsWithSort = sData.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortTotalsCache.ContainsKey(p.SortNo)).ToList();
                    decimal totalPick = 0m;
                    foreach (var l in sLoomsWithSort) totalPick += (decimal)sortTotalsCache[l.SortNo!].Pick;
                    var shiftPick = sLoomsWithSort.Any() ? Math.Round(totalPick / sLoomsWithSort.Count, 2) : 0m;

                    var shiftCalcProd = 0.0;
                    if (shiftAvgRpm > 0 && shiftPick > 1.25m && sData.Count > 0)
                    {
                        if (calcProdFormula != null)
                            shiftCalcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> { { "AvgRPM", (double)shiftAvgRpm }, { "LoomCount", (double)sData.Count }, { "AvgPPI", (double)shiftPick } });
                        else
                            shiftCalcProd = (shiftAvgRpm * sData.Count * 720.0) / ((double)shiftPick * 39.37);
                    }

                    var eff = (effFormula != null && shiftCalcProd > 0)
                        ? (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> { { "Production", (double)actualProd }, { "CalculatedProduction", shiftCalcProd } })
                        : 0m;
                    
                    var shiftDetentions = majDetTodayTop.Where(d => d.GroupId == group.GroupId && d.Shift == s).ToList();
                    var detMins = shiftDetentions.Where(d => detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal).Sum(d => d.Minutes);
                    
                    var lossEff = (lossEffFormula != null && detMins > 0) ? (decimal)_formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double> { { "Minutes", (double)detMins } }) : 0m;
                    var totalEff = (totalEffFormula != null) ? (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double> { { "Efficiency", (double)eff }, { "LossEfficiency", (double)lossEff } }) : eff + lossEff;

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
                var pData = shiftPerformanceData[s];
                var sEffToday = pData.TotalRunningLooms > 0 ? Math.Round(pData.WeightedEffSum / pData.TotalRunningLooms, 2, MidpointRounding.AwayFromZero) : 0m;
                var sEffMtd = shiftMtdRunningLooms[s] > 0 ? Math.Round(shiftMtdWeightedSum[s] / shiftMtdRunningLooms[s], 2, MidpointRounding.AwayFromZero) : 0m;

                shiftPerformance.Add(new ShiftPerformanceDto
                {
                    Shift = s,
                    TodayProduction = pData.ActualProd,
                    TodayEfficiency = sEffToday,
                    MtdProduction = pData.ActualMtd,
                    MtdEfficiency = sEffMtd,
                    Trend = sEffToday > sEffMtd ? "up" : sEffToday < sEffMtd ? "down" : "stable"
                });
            }


            // Calculate Global Plant Efficiency for Dashboard Header (Simple Average of Shifts)
            var todayOverallEff = shiftPerformance.Any() ? Math.Round(shiftPerformance.Average(s => s.TodayEfficiency), 2, MidpointRounding.AwayFromZero) : 0m;
            var mtdOverallEff = shiftPerformance.Any() ? Math.Round(shiftPerformance.Average(s => s.MtdEfficiency), 2, MidpointRounding.AwayFromZero) : 0m;

            var majorDetentionList = new List<MajorDetentionDto>();
            var reasons = new[] { "ReedChange", "Electrical", "Maintenance", "Other" };

            foreach (var reason in reasons)
            {
                decimal todayVal = todayDetentions.Sum(d => (decimal?)(reason == "ReedChange" ? d.ReedChange : reason == "Electrical" ? d.Electrical : reason == "Maintenance" ? d.Maintenance : d.Other) ?? 0);
                decimal mtdVal = mtdDetentions.Sum(d => (decimal?)(reason == "ReedChange" ? d.ReedChange : reason == "Electrical" ? d.Electrical : reason == "Maintenance" ? d.Maintenance : d.Other) ?? 0);
                int affected = todayDetentions.Where(d => (decimal?)(reason == "ReedChange" ? d.ReedChange : reason == "Electrical" ? d.Electrical : reason == "Maintenance" ? d.Maintenance : d.Other) > 0).Select(d => d.LoomNo).Distinct().Count();

                if (todayVal > 0 || mtdVal > 0)
                    majorDetentionList.Add(new MajorDetentionDto { Type = reason, Today = Math.Round(todayVal, 0), UpToDate = Math.Round(mtdVal, 0), AffectedLooms = affected });
            }

            return Ok(new DashboardStatsDto
            {
                TodayProduction = todayProd,
                TodayEfficiency = todayOverallEff,
                ActiveLooms = activeLooms,
                TotalDetention = totalDetentionHours,
                ShiftPerformance = shiftPerformance,
                ProductionTrend = trendDtos,
                MajorDetentions = majorDetentionList.OrderByDescending(d => d.Today).ToList()
            });
        }
    }
}
