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

            // Global Formula Cache - Fetch necessary formulae once
            var pickFormula = await _formulaService.GetEffectiveFormulaAsync("Avg Pick", today);
            var epiFormula = await _formulaService.GetEffectiveFormulaAsync("Avg EPI", today);
            var effFormula = await _formulaService.GetEffectiveFormulaAsync("Efficiency", today);
            var calcProdFormula = await _formulaService.GetEffectiveFormulaAsync("CalculatedProduction", today);
            var lossEffFormula = await _formulaService.GetEffectiveFormulaAsync("LossEfficiency", today);
            var totalMajDetFormula = await _formulaService.GetEffectiveFormulaAsync("TotalMajorDetention", today);
            var totalEffFormula = await _formulaService.GetEffectiveFormulaAsync("TotalEfficiency", today);

            // Fetch Detention Data Early
            var detentionReasonsDict = await _context.DetentionReasons
                .Where(r => r.IsActive)
                .ToDictionaryAsync(r => r.Id, r => r);

            var majDetTodayTop = await _context.MajorDetentionEntries
                .Where(d => d.Date.Date == today)
                .ToListAsync();

            var majDetMtdTop = await _context.MajorDetentionEntries
                .Where(d => d.Date.Date >= monthStart && d.Date.Date <= today)
                .ToListAsync();

            // SortMaster Metrics Cache (O(1) lookups)
            var sortTotalsCache = new Dictionary<string, (double Epi, double Pick)>();
            foreach (var s in sortLookup.Values)
            {
                var pDict = new Dictionary<string, double> {
                    { "EndsInch1", (double)(s.EndsInch1 ?? 0) },
                    { "PicksInch1", (double)(s.PicksInch1 ?? 0) },
                    { "PicksInch2", (double)(s.PicksInch2 ?? 0) },
                    { "PicksInch3", (double)(s.PicksInch3 ?? 0) }
                };
                
                double evalPick = pickFormula != null ? _formulaService.Evaluate(pickFormula.Expression, pDict) : 0;
                double evalEpi = epiFormula != null ? _formulaService.Evaluate(epiFormula.Expression, pDict) : 0;
                
                sortTotalsCache[s.SortNo] = (evalEpi, evalPick);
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
                    
                    var tAvgRpm = tData.Any(p => (p.RPM ?? 0) > 0) ? tData.Where(p => (p.RPM ?? 0) > 0).Average(p => (double)(p.RPM ?? 0)) : 0;
                    
                    var tLoomsWithSort = tData.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortLookup.ContainsKey(p.SortNo)).ToList();
                    var tTotalPick = 0m;
                    foreach(var loom in tLoomsWithSort) {
                        if (sortTotalsCache.TryGetValue(loom.SortNo!, out var metrics)) {
                            tTotalPick += (decimal)metrics.Pick;
                        }
                    }
                    var tPick = tLoomsWithSort.Any() ? Math.Round(tTotalPick / tLoomsWithSort.Count, 2) : 0m;

                    if (calcProdFormula != null && tAvgRpm > 0 && tPick > 1.25m)
                    {
                        tCalcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                        {
                            { "AvgRPM", tAvgRpm },
                            { "LoomCount", tData.Count },
                            { "AvgPPI", (double)tPick }
                        });
                    }
                    
                    if (effFormula != null && tCalcProd > 0)
                    {
                        tEff = _formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                        {
                            { "Production", (double)tProd },
                            { "CalculatedProduction", tCalcProd }
                        });
                    }
                    else
                    {
                        tEff = tCalcProd > 0 ? ((double)tProd / tCalcProd) * 100 : 0; // Fallback
                    }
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
                        if (sortTotalsCache.TryGetValue(loom.SortNo!, out var metrics)) {
                            mTotalPick += (decimal)metrics.Pick;
                        }
                    }
                    var mPick = mLoomsWithSort.Any() ? Math.Round(mTotalPick / mLoomsWithSort.Count, 2) : 0m;

                    if (calcProdFormula != null && mAvgRpm > 0 && mPick > 1.25m)
                    {
                        mCalcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                        {
                            { "AvgRPM", mAvgRpm },
                            { "LoomCount", mData.Count },
                            { "AvgPPI", (double)mPick }
                        });
                    }
                    
                    if (effFormula != null && mCalcProd > 0)
                    {
                        mEff = _formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                        {
                            { "Production", (double)mProd },
                            { "CalculatedProduction", mCalcProd }
                        });
                    }
                    else
                    {
                        mEff = mCalcProd > 0 ? ((double)mProd / mCalcProd) * 100 : 0; // Fallback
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
                    TodayEfficiency = (decimal)tEff,
                    UptoDateProduction = mProd,
                    UptoDateEfficiency = (decimal)mEff,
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

            result.OverallTodayEff = totalTodayCalc > 0 ? (decimal)((double)totalTodayProd / totalTodayCalc * 100) : 0;
            result.OverallUptoDateEff = totalMtdCalc > 0 ? (decimal)((double)totalMtdProd / totalMtdCalc * 100) : 0;
            
            return Ok(result);
        }
    }
}
