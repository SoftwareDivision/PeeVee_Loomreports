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

                GroupWiseReportDto groupWiseData;
                GroupWiseReportDto mtdGroupWiseData = null;

                if (queryStart == queryEnd)
                {
                    // Single date mode (Current):
                    // Today = targetDate (queryEnd)
                    // MTD = monthStart to queryEnd
                    var groupWiseActionResult = await GetGroupWiseReport(queryEnd, string.IsNullOrEmpty(shift) || shift == "All" ? null : shift, monthStart, queryEnd, null);
                    if (groupWiseActionResult.Value != null)
                    {
                        groupWiseData = groupWiseActionResult.Value;
                    }
                    else if (groupWiseActionResult.Result is OkObjectResult okResult && okResult.Value is GroupWiseReportDto data)
                    {
                        groupWiseData = data;
                    }
                    else
                    {
                        return groupWiseActionResult.Result ?? StatusCode(500, "Failed to fetch underlying group-wise production data.");
                    }
                    mtdGroupWiseData = groupWiseData; // In single day mode, MTD data is computed startOfMonth to targetDate in the same call
                }
                else
                {
                    // Custom Date Range mode:
                    // 1. Fetch range data (queryStart to queryEnd) for "Today/Period" metrics
                    var rangeActionResult = await GetGroupWiseReport(queryEnd, string.IsNullOrEmpty(shift) || shift == "All" ? null : shift, queryStart, queryEnd, null);
                    if (rangeActionResult.Value != null)
                    {
                        groupWiseData = rangeActionResult.Value;
                    }
                    else if (rangeActionResult.Result is OkObjectResult okResult && okResult.Value is GroupWiseReportDto data)
                    {
                        groupWiseData = data;
                    }
                    else
                    {
                        return rangeActionResult.Result ?? StatusCode(500, "Failed to fetch underlying group-wise range data.");
                    }

                    // 2. Fetch month-to-date data (monthStart to queryEnd) for "MTD" metrics
                    var mtdActionResult = await GetGroupWiseReport(queryEnd, string.IsNullOrEmpty(shift) || shift == "All" ? null : shift, monthStart, queryEnd, null);
                    if (mtdActionResult.Value != null)
                    {
                        mtdGroupWiseData = mtdActionResult.Value;
                    }
                    else if (mtdActionResult.Result is OkObjectResult okResult && okResult.Value is GroupWiseReportDto mtdData)
                    {
                        mtdGroupWiseData = mtdData;
                    }
                    else
                    {
                        return mtdActionResult.Result ?? StatusCode(500, "Failed to fetch underlying group-wise MTD data.");
                    }
                }

                // Load database master records for helper functions
                var groups = await _context.LoomGroups.ToListAsync();
                var allGroupLoomNos = groups.SelectMany(g => ParseLoomRanges(g.LoomRanges)).ToHashSet();

                var sorts = await _context.SortMaster.AsNoTracking().ToListAsync();

                // Calculate broader date range to include trend (last 7 days) and MTD dates
                var trendStart = queryEnd.AddDays(-6);
                var broaderStart = queryStart;
                if (monthStart < broaderStart) broaderStart = monthStart;
                if (trendStart < broaderStart) broaderStart = trendStart;

                // Fetch raw range data for active loom counts and sort details
                var rangeDataQuery = _context.DailyProduction.AsNoTracking()
                    .Where(p => p.ProductionDate >= broaderStart && p.ProductionDate <= queryEnd);
                
                if (!string.IsNullOrEmpty(shift) && shift != "All")
                    rangeDataQuery = rangeDataQuery.Where(p => p.ShiftName == shift);

                var rangeData = await rangeDataQuery.ToListAsync();

                // Filter raw data to the selected range for period KPIs
                var selectedRangeData = rangeData
                    .Where(p => p.ProductionDate >= queryStart && p.ProductionDate <= queryEnd)
                    .ToList();

                // Distinct count of active looms belonging to the plant loom groups
                var rangeActiveLooms = selectedRangeData
                    .Where(p => int.TryParse(p.LoomNo, out int lNo) && allGroupLoomNos.Contains(lNo))
                    .Select(p => p.LoomNo)
                    .Distinct()
                    .Count();

                // Total detention hours (from MajorDetentionEntries)
                var detentionReasonsDict = await _context.DetentionReasons.Where(r => r.IsActive).ToDictionaryAsync(r => r.Id, r => r);
                var mtdMajDet = await _context.MajorDetentionEntries.AsNoTracking()
                    .Where(d => d.Date >= monthStart && d.Date <= queryEnd)
                    .ToListAsync();

                var rangeMajDet = mtdMajDet.Where(d => d.Date >= queryStart && d.Date <= queryEnd).ToList();
                if (!string.IsNullOrEmpty(shift) && shift != "All")
                    rangeMajDet = rangeMajDet.Where(d => d.Shift == shift).ToList();

                var totalMajDetMins = rangeMajDet
                    .Where(d => detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal)
                    .Sum(d => d.Minutes);

                var totalDetentionHours = Math.Round((decimal)totalMajDetMins / 60.0m, 2);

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

                // Sort metrics
                var activeSortsInLogs = selectedRangeData
                    .Where(p => !string.IsNullOrEmpty(p.SortNo) && int.TryParse(p.LoomNo, out int lNo) && allGroupLoomNos.Contains(lNo))
                    .Select(p => p.SortNo!)
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);

                var activeSorts = sorts.Where(s => activeSortsInLogs.Contains(s.SortNo)).ToList();
                var noOfSorts = activeSortsInLogs.Count;

                var noOfWefts = activeSorts
                    .Where(s => !string.IsNullOrEmpty(s.WeftCount1))
                    .Select(s => s.WeftCount1!)
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .Count();

                var reedSpaceValues = activeSorts
                    .Where(s => !string.IsNullOrEmpty(s.ReedSpace))
                    .Select(s => {
                        var clean = new string(s.ReedSpace!.Where(c => char.IsDigit(c) || c == '.').ToArray());
                        return decimal.TryParse(clean, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var v) ? v : (decimal?)null;
                    })
                    .Where(v => v.HasValue && v.Value > 0)
                    .Select(v => v!.Value)
                    .ToList();
                var avgReedSpace = reedSpaceValues.Any() ? Math.Round(reedSpaceValues.Average(), 2) : 0m;

                // Shift Summary performance mapping (Conditional mapping for range vs single date)
                var shiftPerformance = new List<ShiftPerformanceDto>();
                foreach (var s in groupWiseData.ShiftSummary)
                {
                    var mtdShift = mtdGroupWiseData?.ShiftSummary.FirstOrDefault(ms => ms.Shift == s.Shift);
                    
                    var todayProd = queryStart == queryEnd ? s.Production.Today : s.Production.UpToDate;
                    var todayEff = queryStart == queryEnd ? s.Efficiency.Today : s.Efficiency.UpToDate;
                    
                    var mtdProd = mtdShift != null ? mtdShift.Production.UpToDate : s.Production.UpToDate;
                    var mtdEff = mtdShift != null ? mtdShift.Efficiency.UpToDate : s.Efficiency.UpToDate;

                    shiftPerformance.Add(new ShiftPerformanceDto
                    {
                        Shift = s.Shift,
                        TodayProduction = Math.Round(todayProd, 2),
                        TodayEfficiency = Math.Round(todayEff, 2),
                        MtdProduction = Math.Round(mtdProd, 2),
                        MtdEfficiency = Math.Round(mtdEff, 2),
                        Trend = todayEff > mtdEff ? "up" : todayEff < mtdEff ? "down" : "stable"
                    });
                }

                // Production trend mapping
                var trendDtos = groupWiseData.DailyComparison.Select(c => new TrendDataDto
                {
                    Date = c.Date,
                    Production = Math.Round(c.TotalProduction, 2),
                    Efficiency = Math.Round(c.AvgEfficiency, 2)
                }).ToList();

                // Date-wise summary mapping
                var dateWiseSummary = trendDtos.Select(t => new DateWiseSummaryDto
                {
                    Date = t.Date,
                    Production = t.Production,
                    Efficiency = t.Efficiency,
                    ActiveLooms = rangeData
                        .Where(p => p.ProductionDate.ToString("dd MMM") == t.Date && int.TryParse(p.LoomNo, out int lNo) && allGroupLoomNos.Contains(lNo))
                        .Select(p => p.LoomNo).Distinct().Count()
                }).ToList();

                // Month-wise summary mapping
                var monthWiseSummary = trendDtos
                    .GroupBy(t => {
                        if (DateTime.TryParseExact(t.Date + $" {queryEnd.Year}", "dd MMM yyyy",
                            System.Globalization.CultureInfo.InvariantCulture,
                            System.Globalization.DateTimeStyles.None, out var dt))
                            return dt.ToString("MMM yyyy");
                        return t.Date;
                    })
                    .Select(g => new MonthWiseSummaryDto
                    {
                        Month = g.Key,
                        Production = Math.Round(g.Sum(t => t.Production), 2),
                        Efficiency = g.Any() ? Math.Round(g.Average(t => t.Efficiency), 2) : 0m,
                        ActiveLooms = rangeData
                            .Where(p => p.ProductionDate.ToString("MMM yyyy") == g.Key && int.TryParse(p.LoomNo, out int lNo) && allGroupLoomNos.Contains(lNo))
                            .Select(p => p.LoomNo).Distinct().Count()
                    })
                    .ToList();

                var dashboardProd = queryStart == queryEnd ? groupWiseData.PlantAvg.TotalMeters.Today : groupWiseData.PlantAvg.TotalMeters.UpToDate;
                var dashboardEff = queryStart == queryEnd ? groupWiseData.PlantAvg.AverageEfficiency.Today : groupWiseData.PlantAvg.AverageEfficiency.UpToDate;

                var dashboardEPI = queryStart == queryEnd ? groupWiseData.PlantAvg.AvgEPI.Today : groupWiseData.PlantAvg.AvgEPI.UpToDate;
                var dashboardPPI = queryStart == queryEnd ? groupWiseData.PlantAvg.AvgPick.Today : groupWiseData.PlantAvg.AvgPick.UpToDate;
                var dashboardRPM = queryStart == queryEnd ? groupWiseData.PlantAvg.AvgRPM.Today : groupWiseData.PlantAvg.AvgRPM.UpToDate;

                return Ok(new DashboardStatsDto
                {
                    TodayProduction = Math.Round(dashboardProd, 2),
                    TodayEfficiency = Math.Round(dashboardEff, 2),
                    ActiveLooms = rangeActiveLooms,
                    TotalDetention = totalDetentionHours,
                    AvgEPI = Math.Round(dashboardEPI, 2),
                    AvgPPI = Math.Round(dashboardPPI, 2),
                    AvgRPM = Math.Round(dashboardRPM, 2),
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
