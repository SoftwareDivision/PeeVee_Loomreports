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

            var trendData = await trendQuery
                .GroupBy(p => p.ProductionDate)
                .Select(g => new
                {
                    Date = g.Key,
                    Production = g.Sum(p => p.ProductionMeters ?? 0),
                    Efficiency = g.Where(x => x.RunMinutes > 0).Average(p => p.Efficiency ?? 0)
                })
                .OrderBy(x => x.Date)
                .ToListAsync();

            // 4. Major Detentions (Grouped by Reason columns)
            var todayDetQuery = _context.DetentionData.AsNoTracking()
                .Where(d => d.Date == today);
            
            if (!string.IsNullOrEmpty(shift))
                todayDetQuery = todayDetQuery.Where(d => d.Shift == shift);

            var mtdDetQuery = _context.DetentionData.AsNoTracking()
                .Where(d => d.Date >= monthStart && d.Date <= today);

            if (!string.IsNullOrEmpty(shift))
                mtdDetQuery = mtdDetQuery.Where(d => d.Shift == shift);

            // Execute queries sequentially due to EF Core concurrency limitations
            var todayData = await todayDataQuery.ToListAsync();
            var mtdData = await mtdDataQuery.ToListAsync();
            var todayDetentions = await todayDetQuery.ToListAsync();
            var mtdDetentions = await mtdDetQuery.ToListAsync();

            var todayProd = todayData.Sum(p => p.ProductionMeters ?? 0);
            var todayEff = await EvaluateAverageAsync("AverageEfficiency", today, todayData.Where(p => (p.Efficiency ?? 0) > 0), p => new Dictionary<string, double> { { "Efficiency", (double)(p.Efficiency ?? 0) } });
            var activeLooms = todayData.Select(p => p.LoomNo).Distinct().Count();
            var totalStopMins = todayData.Sum(p => p.StopMinutes ?? 0);
            var totalDetentionHours = Math.Round(totalStopMins / 60.0m, 1);

            // 2. Shift Performance
            var shifts = new[] { "A", "B", "C" };
            var shiftPerformance = new List<ShiftPerformanceDto>();
            
            foreach (var shiftName in shifts)
            {
                var sData = todayData.Where(p => p.ShiftName == shiftName).ToList();
                var sMtdData = mtdData.Where(p => p.ShiftName == shiftName).ToList();

                var sTodayEff = await EvaluateAverageAsync("AverageEfficiency", today, sData.Where(p => (p.Efficiency ?? 0) > 0), p => new Dictionary<string, double> { { "Efficiency", (double)(p.Efficiency ?? 0) } });
                var sMtdEff = await EvaluateAverageAsync("AverageEfficiency", today, sMtdData.Where(p => (p.Efficiency ?? 0) > 0), p => new Dictionary<string, double> { { "Efficiency", (double)(p.Efficiency ?? 0) } });

                shiftPerformance.Add(new ShiftPerformanceDto
                {
                    Shift = shiftName,
                    TodayProduction = sData.Sum(p => p.ProductionMeters ?? 0),
                    TodayEfficiency = sTodayEff,
                    MtdProduction = sMtdData.Sum(p => p.ProductionMeters ?? 0),
                    MtdEfficiency = sMtdEff,
                    Trend = sTodayEff > sMtdEff ? "up" : sTodayEff < sMtdEff ? "down" : "stable"
                });
            }

            var trendDtos = trendData.Select(t => new TrendDataDto
            {
                Date = t.Date.ToString("dd MMM"),
                Production = t.Production,
                Efficiency = t.Efficiency
            }).ToList();

            var majorDetentionList = new List<MajorDetentionDto>();
            var reasons = new[] { "ReedChange", "Electrical", "Maintenance", "General", "PowerFailure", "Compressor", "LabourShort", "Other" }; // Matches model property names roughly

            foreach (var reason in reasons)
            {
                decimal todayVal = 0;
                decimal mtdVal = 0;
                int affectedLooms = 0;

                if (reason == "ReedChange")
                {
                    todayVal = todayDetentions.Sum(d => d.ReedChange ?? 0);
                    mtdVal = mtdDetentions.Sum(d => d.ReedChange ?? 0);
                    affectedLooms = todayDetentions.Where(d => d.ReedChange > 0).Select(d => d.LoomNo).Distinct().Count();
                }
                else if (reason == "Electrical")
                {
                    todayVal = todayDetentions.Sum(d => d.Electrical ?? 0);
                    mtdVal = mtdDetentions.Sum(d => d.Electrical ?? 0);
                    affectedLooms = todayDetentions.Where(d => d.Electrical > 0).Select(d => d.LoomNo).Distinct().Count();
                }
                else if (reason == "Maintenance")
                {
                    todayVal = todayDetentions.Sum(d => d.Maintenance ?? 0);
                    mtdVal = mtdDetentions.Sum(d => d.Maintenance ?? 0);
                    affectedLooms = todayDetentions.Where(d => d.Maintenance > 0).Select(d => d.LoomNo).Distinct().Count();
                }
                else if (reason == "General")
                {
                    todayVal = todayDetentions.Sum(d => d.General ?? 0);
                    mtdVal = mtdDetentions.Sum(d => d.General ?? 0);
                    affectedLooms = todayDetentions.Where(d => d.General > 0).Select(d => d.LoomNo).Distinct().Count();
                }
                else if (reason == "PowerFailure")
                {
                    todayVal = todayDetentions.Sum(d => d.PowerFailure ?? 0);
                    mtdVal = mtdDetentions.Sum(d => d.PowerFailure ?? 0);
                    affectedLooms = todayDetentions.Where(d => d.PowerFailure > 0).Select(d => d.LoomNo).Distinct().Count();
                }
                else if (reason == "Compressor")
                {
                    todayVal = todayDetentions.Sum(d => d.Compressor ?? 0);
                    mtdVal = mtdDetentions.Sum(d => d.Compressor ?? 0);
                    affectedLooms = todayDetentions.Where(d => d.Compressor > 0).Select(d => d.LoomNo).Distinct().Count();
                }
                else if (reason == "LabourShort")
                {
                    todayVal = todayDetentions.Sum(d => d.LabourShort ?? 0);
                    mtdVal = mtdDetentions.Sum(d => d.LabourShort ?? 0);
                    affectedLooms = todayDetentions.Where(d => d.LabourShort > 0).Select(d => d.LoomNo).Distinct().Count();
                }
                else if (reason == "Other")
                {
                    todayVal = todayDetentions.Sum(d => d.Other ?? 0);
                    mtdVal = mtdDetentions.Sum(d => d.Other ?? 0);
                    affectedLooms = todayDetentions.Where(d => d.Other > 0).Select(d => d.LoomNo).Distinct().Count();
                }

                if (todayVal > 0 || mtdVal > 0)
                {
                    majorDetentionList.Add(new MajorDetentionDto
                    {
                        Type = reason,
                        Today = Math.Round(todayVal, 0),
                        UpToDate = Math.Round(mtdVal, 0),
                        AffectedLooms = affectedLooms
                    });
                }
            }

            return Ok(new DashboardStatsDto
            {
                TodayProduction = todayProd,
                TodayEfficiency = todayEff,
                ActiveLooms = activeLooms,
                TotalDetention = totalDetentionHours,
                ShiftPerformance = shiftPerformance,
                ProductionTrend = trendDtos,
                MajorDetentions = majorDetentionList.OrderByDescending(d => d.Today).ToList()
            });
        }
    }
}
