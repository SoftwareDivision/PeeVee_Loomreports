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
                    
                    var shiftAvgRpm = sData.Any() ? Math.Round(sData.Average(p => (double)(p.RPM ?? 0)), 2) : 0;
                    var shiftTotalPick = sData.Sum(p => p.PPI ?? 0);
                    var loomsWithStatusCount = sData.Count(p => (p.PPI ?? 0) > 0);
                    var shiftPick = loomsWithStatusCount > 0 ? Math.Round(shiftTotalPick / loomsWithStatusCount, 2) : 0m;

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
                            eff = Math.Round((decimal)(((double)actualProd / shiftCalcProd) * 100), 2, MidpointRounding.AwayFromZero);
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
                        current.WeightedEffSum + (sData.Count * eff),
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
                var sEffToday = data.TotalRunningLooms > 0 ? Math.Round(data.WeightedEffSum / data.TotalRunningLooms, 2, MidpointRounding.AwayFromZero) : 0m;

                // MTD Stats (Shift-wide Aggregate)
                var sMtd = mtdData.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();
                var sRpmMtd = sMtd.Any() ? sMtd.Average(p => (double)(p.RPM ?? 0)) : 0.0;
                var sPickMtd = sMtd.Count(p => (p.PPI ?? 0) > 0) > 0 ? (double)(sMtd.Sum(p => p.PPI ?? 0) / sMtd.Count(p => (p.PPI ?? 0) > 0)) : 0.0;
                
                var sCalcMtd = 0.0;
                if (calcProdFormula != null && sRpmMtd > 0 && sPickMtd > 1.25 && sMtd.Count > 0)
                    sCalcMtd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> { { "AvgRPM", sRpmMtd }, { "LoomCount", (double)sMtd.Count }, { "AvgPPI", sPickMtd } });

                var sEffMtd = 0m;
                if (sCalcMtd > 0 && effFormula != null)
                    sEffMtd = Math.Round((decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> { { "Production", (double)data.ActualMtd }, { "CalculatedProduction", sCalcMtd } }), 2, MidpointRounding.AwayFromZero);

                shiftPerformance.Add(new ShiftPerformanceDto
                {
                    Shift = s,
                    TodayProduction = data.ActualProd,
                    TodayEfficiency = sEffToday,
                    MtdProduction = data.ActualMtd,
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
