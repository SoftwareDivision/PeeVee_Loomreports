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
            [FromQuery] DateTime? date,
            [FromQuery] string? shift)
        {
            var today = date ?? DateTime.UtcNow.Date;
            var monthStart = new DateTime(today.Year, today.Month, 1);
            var sevenDaysAgo = today.AddDays(-6); // Include today = 7 days

            // 1. Today's Stats
            var todayDataQuery = _context.DailyProduction
                .Where(p => p.ProductionDate.Date == today);
            
            if (!string.IsNullOrEmpty(shift))
                todayDataQuery = todayDataQuery.Where(p => p.ShiftName == shift);

            var todayData = await todayDataQuery.ToListAsync();

            var mtdDataQuery = _context.DailyProduction
                .Where(p => p.ProductionDate.Date >= monthStart && p.ProductionDate.Date <= today);

            if (!string.IsNullOrEmpty(shift))
                mtdDataQuery = mtdDataQuery.Where(p => p.ShiftName == shift);

            var mtdData = await mtdDataQuery.ToListAsync();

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

                var sTodayProd = Math.Round(sData.Sum(p => p.ProductionMeters ?? 0), 0);
                var sTodayEff = Math.Round(await EvaluateAverageAsync("AverageEfficiency", today, sData.Where(p => (p.Efficiency ?? 0) > 0), p => new Dictionary<string, double> { { "Efficiency", (double)(p.Efficiency ?? 0) } }), 1);
                
                var sMtdProd = Math.Round(sMtdData.Sum(p => p.ProductionMeters ?? 0), 0);
                var sMtdEff = Math.Round(await EvaluateAverageAsync("AverageEfficiency", today, sMtdData.Where(p => (p.Efficiency ?? 0) > 0), p => new Dictionary<string, double> { { "Efficiency", (double)(p.Efficiency ?? 0) } }), 1);

                shiftPerformance.Add(new ShiftPerformanceDto
                {
                    Shift = shiftName,
                    TodayProduction = sTodayProd,
                    TodayEfficiency = sTodayEff,
                    MtdProduction = sMtdProd,
                    MtdEfficiency = sMtdEff,
                    Trend = sTodayEff > sMtdEff ? "up" : sTodayEff < sMtdEff ? "down" : "stable"
                });
            }

            // 3. Trend Data (Last 7 Days)
            var trendQuery = _context.DailyProduction
                .Where(p => p.ProductionDate.Date >= sevenDaysAgo && p.ProductionDate.Date <= today);

            if (!string.IsNullOrEmpty(shift))
                trendQuery = trendQuery.Where(p => p.ShiftName == shift);

            var trendData = await trendQuery
                .GroupBy(p => p.ProductionDate.Date)
                .Select(g => new
                {
                    Date = g.Key,
                    Production = g.Sum(p => p.ProductionMeters ?? 0),
                    Efficiency = g.Where(x => x.RunMinutes > 0).Average(p => p.Efficiency ?? 0)
                })
                .OrderBy(x => x.Date)
                .ToListAsync();

            var trendDtos = trendData.Select(t => new TrendDataDto
            {
                Date = t.Date.ToString("dd MMM"),
                Production = Math.Round(t.Production, 0),
                Efficiency = Math.Round(t.Efficiency, 1)
            }).ToList();

            // 4. Major Detentions (Grouped by Reason columns)
            var todayDetQuery = _context.DetentionData
                .Where(d => d.Date.Date == today);
            
            if (!string.IsNullOrEmpty(shift))
                todayDetQuery = todayDetQuery.Where(d => d.Shift == shift);

            var todayDetentions = await todayDetQuery.ToListAsync();

            var mtdDetQuery = _context.DetentionData
                .Where(d => d.Date.Date >= monthStart && d.Date.Date <= today);

            if (!string.IsNullOrEmpty(shift))
                mtdDetQuery = mtdDetQuery.Where(d => d.Shift == shift);

            var mtdDetentions = await mtdDetQuery.ToListAsync();

            var majorDetentionList = new List<MajorDetentionDto>();
            var reasons = new[] { "PowerFailure", "Compressor", "LabourShort", "Other" }; // Matches model property names roughly

            foreach (var reason in reasons)
            {
                decimal todayVal = 0;
                decimal mtdVal = 0;
                int affectedLooms = 0;

                if (reason == "PowerFailure")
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
                    todayVal = todayDetentions.Sum(d => (d.Other ?? 0) + (d.General ?? 0)); // Combine General + Other
                    mtdVal = mtdDetentions.Sum(d => (d.Other ?? 0) + (d.General ?? 0));
                    affectedLooms = todayDetentions.Where(d => ((d.Other ?? 0) + (d.General ?? 0)) > 0).Select(d => d.LoomNo).Distinct().Count();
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
                TodayProduction = Math.Round(todayProd, 0),
                TodayEfficiency = Math.Round(todayEff, 1),
                ActiveLooms = activeLooms,
                TotalDetention = totalDetentionHours,
                ShiftPerformance = shiftPerformance,
                ProductionTrend = trendDtos,
                MajorDetentions = majorDetentionList.OrderByDescending(d => d.Today).ToList()
            });
        }
    }
}
