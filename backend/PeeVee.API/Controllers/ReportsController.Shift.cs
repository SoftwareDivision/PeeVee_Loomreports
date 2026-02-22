using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.DTOs;
using System;
using System.Linq;
using System.Threading.Tasks;

namespace PeeVee.API.Controllers
{
    public partial class ReportsController : ControllerBase
    {
        // ─────────────────────────────────────────────
        //  7. Shift Wise Production Report
        //  Aggregates production and efficiency by shift (Today vs Month-to-Date)
        // ─────────────────────────────────────────────
        [HttpGet("shift-wise")]
        [PeeVee.API.Attributes.PagePermission("Reports Dashboard")]
        public async Task<ActionResult<ShiftWiseReportDto>> GetShiftWiseReport([FromQuery] DateTime? date)
        {
            var today = date ?? DateTime.UtcNow.Date;
            var monthStart = new DateTime(today.Year, today.Month, 1);
            
            // Fetch all shifts
            var shifts = await _context.ShiftMaster
                .OrderBy(s => s.ShiftName)
                .Select(s => s.ShiftName)
                .ToListAsync();

            // Fetch SortMaster for PPI lookup
            var sortLookup = (await _context.SortMaster.ToListAsync()).ToDictionary(s => s.SortNo, s => s);

            // Fetch Today's raw data (only looms with ProductionMeters > 0)
            var todayRaw = await _context.DailyProduction
                .Where(p => p.ProductionDate.Date == today && (p.ProductionMeters ?? 0) > 0)
                .ToListAsync();

            // Fetch MTD raw data (only looms with ProductionMeters > 0)
            var mtdRaw = await _context.DailyProduction
                .Where(p => p.ProductionDate.Date >= monthStart && p.ProductionDate.Date <= today && (p.ProductionMeters ?? 0) > 0)
                .ToListAsync();

            var result = new ShiftWiseReportDto();

            foreach (var shift in shifts)
            {
                var tData = todayRaw.Where(p => p.ShiftName == shift).ToList();
                var mData = mtdRaw.Where(p => p.ShiftName == shift).ToList();

                // Today's Efficiency
                double tEff = 0;
                decimal tProd = tData.Sum(p => p.ProductionMeters ?? 0);
                if (tData.Any())
                {
                    var tLoomCount = tData.Select(p => p.LoomNo).Distinct().Count();
                    var tAvgRpm = tData.Any(p => (p.RPM ?? 0) > 0) ? tData.Where(p => (p.RPM ?? 0) > 0).Average(p => (double)(p.RPM ?? 0)) : 0;
                    var tSortNos = tData.Select(p => p.SortNo).Distinct().ToList();
                    var tSorts = tSortNos.Where(s => !string.IsNullOrEmpty(s) && sortLookup.ContainsKey(s)).Select(s => sortLookup[s!]).ToList();
                    var tAvgPpi = tSorts.Any() ? tSorts.Average(s => (double)((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0))) : 0;
                    
                    if (tAvgRpm > 0 && tLoomCount > 0 && tAvgPpi > 1.25)
                    {
                        var calcProd = await _formulaService.EvaluateAsync("CalculatedProduction", today, new Dictionary<string, double>
                        {
                            { "AvgRPM", tAvgRpm }, { "LoomCount", tLoomCount }, { "AvgPPI", tAvgPpi }
                        });
                        tEff = calcProd > 0 ? ((double)tProd / calcProd) * 100 : 0;
                    }
                }

                // MTD Efficiency
                double mEff = 0;
                decimal mProd = mData.Sum(p => p.ProductionMeters ?? 0);
                if (mData.Any())
                {
                    var mLoomCount = mData.Select(p => p.LoomNo).Distinct().Count();
                    var mAvgRpm = mData.Any(p => (p.RPM ?? 0) > 0) ? mData.Where(p => (p.RPM ?? 0) > 0).Average(p => (double)(p.RPM ?? 0)) : 0;
                    var mSortNos = mData.Select(p => p.SortNo).Distinct().ToList();
                    var mSorts = mSortNos.Where(s => !string.IsNullOrEmpty(s) && sortLookup.ContainsKey(s)).Select(s => sortLookup[s!]).ToList();
                    var mAvgPpi = mSorts.Any() ? mSorts.Average(s => (double)((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0))) : 0;
                    
                    if (mAvgRpm > 0 && mLoomCount > 0 && mAvgPpi > 1.25)
                    {
                        var calcProd = await _formulaService.EvaluateAsync("CalculatedProduction", today, new Dictionary<string, double>
                        {
                            { "AvgRPM", mAvgRpm }, { "LoomCount", mLoomCount }, { "AvgPPI", mAvgPpi }
                        });
                        mEff = calcProd > 0 ? ((double)mProd / calcProd) * 100 : 0;
                    }
                }

                result.Shifts.Add(new ShiftWiseItemDto
                {
                    Shift = shift,
                    TodayProduction = tProd,
                    TodayEfficiency = (decimal)tEff,
                    UptoDateProduction = mProd,
                    UptoDateEfficiency = (decimal)mEff
                });
            }

            return Ok(result);
        }
    }
}
