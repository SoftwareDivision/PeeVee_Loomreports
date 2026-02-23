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

                double tEff = 0;
                decimal tProd = tData.Sum(p => p.ProductionMeters ?? 0);
                if (tData.Any())
                {
                    double tCalcProd = 0.0;
                    var tFormula = await _formulaService.GetEffectiveFormulaAsync("CalculatedProduction", today);
                    
                    var tAvgRpm = tData.Any(p => (p.RPM ?? 0) > 0) ? tData.Where(p => (p.RPM ?? 0) > 0).Average(p => (double)(p.RPM ?? 0)) : 0;
                    
                    var tLoomsWithSort = tData.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortLookup.ContainsKey(p.SortNo)).ToList();
                    var tTotalPick = 0m;
                    foreach(var loom in tLoomsWithSort) {
                        var sortItem = sortLookup[loom.SortNo!];
                        var pDict = new Dictionary<string, double> {
                            { "EndsInch1", (double)(sortItem.EndsInch1 ?? 0) },
                            { "PicksInch1", (double)(sortItem.PicksInch1 ?? 0) },
                            { "PicksInch2", (double)(sortItem.PicksInch2 ?? 0) },
                            { "PicksInch3", (double)(sortItem.PicksInch3 ?? 0) }
                        };
                        tTotalPick += (decimal)await _formulaService.EvaluateAsync("Avg Pick", today, pDict);
                    }
                    var tPick = tLoomsWithSort.Any() ? Math.Round(tTotalPick / tLoomsWithSort.Count, 2) : 0m;

                    if (tFormula != null && tAvgRpm > 0 && tPick > 1.25m)
                    {
                        tCalcProd = _formulaService.Evaluate(tFormula.Expression, new Dictionary<string, double>
                        {
                            { "AvgRPM", tAvgRpm },
                            { "LoomCount", tData.Count },
                            { "AvgPPI", (double)tPick }
                        });
                    }
                    tEff = tCalcProd > 0 ? ((double)tProd / tCalcProd) * 100 : 0;
                }

                // MTD Efficiency
                double mEff = 0;
                decimal mProd = mData.Sum(p => p.ProductionMeters ?? 0);
                if (mData.Any())
                {
                    double mCalcProd = 0.0;
                    var mFormula = await _formulaService.GetEffectiveFormulaAsync("CalculatedProduction", today);
                    
                    var mAvgRpm = mData.Any(p => (p.RPM ?? 0) > 0) ? mData.Where(p => (p.RPM ?? 0) > 0).Average(p => (double)(p.RPM ?? 0)) : 0;
                    
                    var mLoomsWithSort = mData.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortLookup.ContainsKey(p.SortNo)).ToList();
                    var mTotalPick = 0m;
                    foreach(var loom in mLoomsWithSort) {
                        var sortItem = sortLookup[loom.SortNo!];
                        var pDict = new Dictionary<string, double> {
                            { "EndsInch1", (double)(sortItem.EndsInch1 ?? 0) },
                            { "PicksInch1", (double)(sortItem.PicksInch1 ?? 0) },
                            { "PicksInch2", (double)(sortItem.PicksInch2 ?? 0) },
                            { "PicksInch3", (double)(sortItem.PicksInch3 ?? 0) }
                        };
                        mTotalPick += (decimal)await _formulaService.EvaluateAsync("Avg Pick", today, pDict);
                    }
                    var mPick = mLoomsWithSort.Any() ? Math.Round(mTotalPick / mLoomsWithSort.Count, 2) : 0m;

                    if (mFormula != null && mAvgRpm > 0 && mPick > 1.25m)
                    {
                        mCalcProd = _formulaService.Evaluate(mFormula.Expression, new Dictionary<string, double>
                        {
                            { "AvgRPM", mAvgRpm },
                            { "LoomCount", mData.Count },
                            { "AvgPPI", (double)mPick }
                        });
                    }
                    mEff = mCalcProd > 0 ? ((double)mProd / mCalcProd) * 100 : 0;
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

            var totalTodayProd = result.Shifts.Sum(s => s.TodayProduction);
            var totalMtdProd = result.Shifts.Sum(s => s.UptoDateProduction);
            
            double GetCalc(ShiftWiseItemDto s, bool today) {
                var prod = today ? (double)s.TodayProduction : (double)s.UptoDateProduction;
                var eff = today ? (double)s.TodayEfficiency : (double)s.UptoDateEfficiency;
                return eff > 0 ? (prod * 100.0 / eff) : 0.0;
            }

            var totalTodayCalc = result.Shifts.Sum(s => GetCalc(s, true));
            var totalMtdCalc = result.Shifts.Sum(s => GetCalc(s, false));

            result.OverallTodayEff = totalTodayCalc > 0 ? (decimal)((double)totalTodayProd / totalTodayCalc * 100) : 0;
            result.OverallUptoDateEff = totalMtdCalc > 0 ? (decimal)((double)totalMtdProd / totalMtdCalc * 100) : 0;
            
            return Ok(result);
        }
    }
}
