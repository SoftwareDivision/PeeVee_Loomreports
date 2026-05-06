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
        public async Task<ActionResult<ShiftWiseReportDto>> GetShiftWiseReport([FromQuery] DateOnly? date)
        {
            var today = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var monthStart = new DateOnly(today.Year, today.Month, 1);
            
            // Fetch all shifts
            var shifts = await _context.ShiftMaster
                .OrderBy(s => s.ShiftName)
                .Select(s => s.ShiftName)
                .ToListAsync();

            // Fetch SortMaster for PPI lookup
            var sortLookup = (await _context.SortMaster.ToListAsync()).ToDictionary(s => s.SortNo, s => s);

            // Fetch Today's raw data (only looms with ProductionMeters > 0)
            var todayRaw = await _context.DailyProduction
                .Where(p => p.ProductionDate == today && (p.ProductionMeters ?? 0) > 0)
                .ToListAsync();

            // Fetch MTD raw data (only looms with ProductionMeters > 0)
            var mtdRaw = await _context.DailyProduction
                .Where(p => p.ProductionDate >= monthStart && p.ProductionDate <= today && (p.ProductionMeters ?? 0) > 0)
                .ToListAsync();

            // Global Formula Cache - Fetch necessary formulae once
            var formulaNames = new[] { "AveragePick", "AverageEPI", "Efficiency", "CalculatedProduction", "LossEfficiency", "TotalMajorDetention", "TotalEfficiency" };
            var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, today);
            
            var pickFormula = formulaMap["AveragePick"];
            var epiFormula = formulaMap["AverageEPI"];
            var effFormula = formulaMap["Efficiency"];
            var calcProdFormula = formulaMap["CalculatedProduction"];
            var lossEffFormula = formulaMap["LossEfficiency"];
            var totalMajDetFormula = formulaMap["TotalMajorDetention"];
            var totalEffFormula = formulaMap["TotalEfficiency"];

            // Fetch Detention Data Early
            var detentionReasonsDict = await _context.DetentionReasons
                .Where(r => r.IsActive)
                .ToDictionaryAsync(r => r.Id, r => r);

            var majDetTodayTop = await _context.MajorDetentionEntries
                .Where(d => d.Date == today)
                .ToListAsync();

            var majDetMtdTop = await _context.MajorDetentionEntries
                .Where(d => d.Date >= monthStart && d.Date <= today)
                .ToListAsync();

            // Fetch snapshots for Today and MTD to ensure historical PPI accuracy
            var mtdSnapshots = await _context.SortAssignmentSnapshots
                .Where(s => s.ProductionDate >= monthStart && s.ProductionDate <= today)
                .ToListAsync();
            
            // Map snapshots for quick lookup: (Date, Shift, LoomNo) -> Calculated Pick
            var snapshotPickLookup = new Dictionary<(DateOnly, string, string), double>();
            foreach (var snap in mtdSnapshots)
            {
                var pDict = new Dictionary<string, double> {
                    { "EPI", (double)(snap.EndsInch1 ?? 0) },
                    { "PPI", (double)((snap.PicksInch1 ?? 0) + (snap.PicksInch2 ?? 0) + (snap.PicksInch3 ?? 0)) }
                };
                double evalPick = pickFormula != null ? _formulaService.Evaluate(pickFormula.Expression, pDict) : 0;
                snapshotPickLookup[(snap.ProductionDate, snap.ShiftName, snap.LoomNo)] = evalPick;
            }

            // Master Sort Metrics (Fallback Cache)
            var masterSortPickCache = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
            foreach (var s in sortLookup.Values)
            {
                var pDict = new Dictionary<string, double> {
                    { "EPI", (double)(s.EndsInch1 ?? 0) },
                    { "PPI", (double)((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0)) }
                };
                masterSortPickCache[s.SortNo] = pickFormula != null ? _formulaService.Evaluate(pickFormula.Expression, pDict) : 0;
            }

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
                    
                    var tAvgRpm = tData.Any(p => (p.RPM ?? 0) > 0) ? Math.Round(tData.Where(p => (p.RPM ?? 0) > 0).Average(p => (double)(p.RPM ?? 0)), 2) : 0;
                    
                    var tTotalPick = 0.0;
                    var tLoomCountWithPick = 0;
                    
                    foreach(var loom in tData) {
                        // Check snapshot first
                        if (snapshotPickLookup.TryGetValue((loom.ProductionDate, loom.ShiftName, loom.LoomNo), out var snapPick)) {
                            tTotalPick += snapPick;
                            tLoomCountWithPick++;
                        }
                        // Fallback to Master
                        else if (!string.IsNullOrEmpty(loom.SortNo) && masterSortPickCache.TryGetValue(loom.SortNo, out var masterPick)) {
                            tTotalPick += masterPick;
                            tLoomCountWithPick++;
                        }
                    }
                    var tPick = tLoomCountWithPick > 0 ? (decimal)Math.Round(tTotalPick / tLoomCountWithPick, 2) : 0m;

                    if (calcProdFormula != null && tAvgRpm > 0 && tPick > 1.25m)
                    {
                        tCalcProd = Math.Round(_formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                        {
                            { "AvgRPM", (double)tAvgRpm },
                            { "LoomCount", (double)tData.Count },
                            { "AvgPPI", (double)tPick }
                        }), 2, MidpointRounding.AwayFromZero);
                    }
                    
                    if (effFormula != null && tCalcProd > 0)
                    {
                        tEff = Math.Round(_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                        {
                            { "Production", (double)tProd },
                            { "CalculatedProduction", tCalcProd }
                        }), 2, MidpointRounding.AwayFromZero);
                    }
                    else
                    {
                        tEff = tCalcProd > 0 ? Math.Round(((double)tProd / tCalcProd) * 100, 2, MidpointRounding.AwayFromZero) : 0;
                    }
                }

                // MTD Efficiency
                double mEff = 0;
                decimal mProd = mData.Sum(p => p.ProductionMeters ?? 0);
                if (mData.Any())
                {
                    double mCalcProd = 0.0;
                    var mFormula = await _formulaService.GetEffectiveFormulaAsync("CalculatedProduction", today);
                    
                    var mAvgRpm = mData.Any(p => (p.RPM ?? 0) > 0) ? Math.Round(mData.Where(p => (p.RPM ?? 0) > 0).Average(p => (double)(p.RPM ?? 0)), 2) : 0;
                    
                    var mTotalPick = 0.0;
                    var mLoomCountWithPick = 0;
                    
                    foreach(var loom in mData) {
                        // Check snapshot first
                        if (snapshotPickLookup.TryGetValue((loom.ProductionDate, loom.ShiftName, loom.LoomNo), out var snapPick)) {
                            mTotalPick += snapPick;
                            mLoomCountWithPick++;
                        }
                        // Fallback to Master
                        else if (!string.IsNullOrEmpty(loom.SortNo) && masterSortPickCache.TryGetValue(loom.SortNo, out var masterPick)) {
                            mTotalPick += masterPick;
                            mLoomCountWithPick++;
                        }
                    }
                    var mPick = mLoomCountWithPick > 0 ? (decimal)Math.Round(mTotalPick / mLoomCountWithPick, 2) : 0m;

                    if (calcProdFormula != null && mAvgRpm > 0 && mPick > 1.25m)
                    {
                        mCalcProd = Math.Round(_formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                        {
                            { "AvgRPM", (double)mAvgRpm },
                            { "LoomCount", (double)mData.Count },
                            { "AvgPPI", (double)mPick }
                        }), 2, MidpointRounding.AwayFromZero);
                    }
                    
                    if (effFormula != null && mCalcProd > 0)
                    {
                        mEff = Math.Round(_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                        {
                            { "Production", (double)mProd },
                            { "CalculatedProduction", mCalcProd }
                        }), 2, MidpointRounding.AwayFromZero);
                    }
                    else
                    {
                        mEff = mCalcProd > 0 ? Math.Round(((double)mProd / mCalcProd) * 100, 2, MidpointRounding.AwayFromZero) : 0;
                    }
                }

                // --- Calculate Detentions for Today ---
                var tDetentions = majDetTodayTop.Where(d => d.Shift == shift).ToList();
                
                var tCalcDetMins = tDetentions
                    .Where(d => detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal)
                    .Sum(d => d.Minutes);

                var tLossEff = 0.0;
                if (lossEffFormula != null && tCalcDetMins > 0)
                {
                    tLossEff = _formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double>
                    {
                        { "Minutes", (double)tCalcDetMins }
                    });
                }

                var tTotalEff = tEff + tLossEff;
                if (totalEffFormula != null)
                {
                    tTotalEff = _formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double>
                    {
                        { "Efficiency", tEff },
                        { "LossEfficiency", tLossEff }
                    });
                }

                // --- Calculate Detentions for MTD ---
                var mDetentions = majDetMtdTop.Where(d => d.Shift == shift).ToList();
                
                var mCalcDetMins = mDetentions
                    .Where(d => detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal)
                    .Sum(d => d.Minutes);

                var mLossEff = 0.0;
                if (lossEffFormula != null && mCalcDetMins > 0)
                {
                    mLossEff = _formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double>
                    {
                        { "Minutes", (double)mCalcDetMins }
                    });
                }

                var mTotalEff = mEff + mLossEff;
                if (totalEffFormula != null)
                {
                    mTotalEff = _formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double>
                    {
                        { "Efficiency", mEff },
                        { "LossEfficiency", mLossEff }
                    });
                }

                result.Shifts.Add(new ShiftWiseItemDto
                {
                    Shift = shift,
                    TodayProduction = tProd,
                    TodayEfficiency = (decimal)Math.Round(tEff, 2),
                    UptoDateProduction = mProd,
                    UptoDateEfficiency = (decimal)Math.Round(mEff, 2),
                    TodayLossEfficiency = (decimal)Math.Round(tLossEff, 2),
                    TodayTotalEfficiency = (decimal)Math.Round(tTotalEff, 2),
                    UptoDateLossEfficiency = (decimal)Math.Round(mLossEff, 2),
                    UptoDateTotalEfficiency = (decimal)Math.Round(mTotalEff, 2)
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

            result.OverallTodayEff = totalTodayCalc > 0 ? (decimal)Math.Round((double)totalTodayProd / totalTodayCalc * 100, 2) : 0;
            result.OverallUptoDateEff = totalMtdCalc > 0 ? (decimal)Math.Round((double)totalMtdProd / totalMtdCalc * 100, 2) : 0;
            
            return Ok(result);
        }
    }
}
