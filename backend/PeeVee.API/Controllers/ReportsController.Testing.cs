using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.DTOs;
using PeeVee.API.Models.Domain;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace PeeVee.API.Controllers
{
    public partial class ReportsController : ControllerBase
    {
        [HttpGet("testing-group-wise")]
        [PeeVee.API.Attributes.PagePermission("Group Wise Report")]
        public async Task<ActionResult<TestingReportResultDto>> GetTestingGroupWiseReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift)
        {
            var targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var targetShift = shift ?? "All";

            var loomGroups = await _context.LoomGroups.ToListAsync();

            // Fetch Production Data (DailyProduction)
            var startOfMonth = new DateOnly(targetDate.Year, targetDate.Month, 1);

            var prodQuery = _context.DailyProduction.Where(p => p.ProductionDate == targetDate);
            if (targetShift != "All") prodQuery = prodQuery.Where(p => p.ShiftName == targetShift);
            var prodData = await prodQuery.ToListAsync();

            var mtdProdData = await _context.DailyProduction
                .Where(p => p.ProductionDate >= startOfMonth && p.ProductionDate <= targetDate)
                .ToListAsync();

            // Fetch Formulas
            var formulaNames = new[] { "CalculatedProduction", "Efficiency", "TotalPick" };
            var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, targetDate);
            var calcProdFormula = formulaMap["CalculatedProduction"];
            var effFormula = formulaMap["Efficiency"];
            var totalPickFormula = formulaMap["TotalPick"];



            // Pre-process loom ranges for quick lookup
            var groupLookup = new Dictionary<string, (string GroupName, int TotalLooms, List<int> LoomNos)>();
            foreach (var group in loomGroups)
            {
                var nos = ParseLoomRanges(group.LoomRanges);
                groupLookup[group.GroupName] = (group.GroupName, nos.Count, nos);
            }

            var result = new TestingReportResultDto();

            var prodWithGroup = prodData
                .Select(p =>
                {
                    var loomNo = int.TryParse(p.LoomNo, out var n) ? n : -1;
                    var groupInfo = groupLookup.Values.FirstOrDefault(g => g.LoomNos.Contains(loomNo));
                    return new { Prod = p, GroupName = groupInfo.GroupName ?? "Unassigned", TotalLooms = groupInfo.TotalLooms };
                })
                .Where(x => x.GroupName != "Unassigned")
                .ToList();

            var mtdWithGroup = mtdProdData
                .Select(p =>
                {
                    var loomNo = int.TryParse(p.LoomNo, out var n) ? n : -1;
                    var groupInfo = groupLookup.Values.FirstOrDefault(g => g.LoomNos.Contains(loomNo));
                    return new { Prod = p, GroupName = groupInfo.GroupName ?? "Unassigned", TotalLooms = groupInfo.TotalLooms };
                })
                .Where(x => x.GroupName != "Unassigned")
                .ToList();

            var groupsInProd = prodWithGroup.Select(x => x.GroupName).Union(mtdWithGroup.Select(x => x.GroupName)).Distinct().OrderBy(g => g).ToList();
            var groupRawAverages = new Dictionary<string, dynamic>();

            foreach (var groupName in groupsInProd)
            {
                var groupRecords = prodWithGroup.Where(x => x.GroupName == groupName).ToList();
                var groupTotalLooms = groupRecords.First().TotalLooms;

                var groupShifts = groupRecords.Select(x => x.Prod.ShiftName).Distinct().OrderBy(s => s).ToList();

                var shiftDetails = new List<TestingGroupDetailDto>();

                foreach (var s in groupShifts)
                {
                    var shiftRecords = groupRecords.Where(x => x.Prod.ShiftName == s).ToList();
                    var runningLoomsList = shiftRecords.Where(x => (x.Prod.ProductionMeters ?? 0) > 0).ToList();

                    foreach (var x in shiftRecords)
                    {
                        var loomNoStr = x.Prod.LoomNo;
                        var mtdLoomRecords = mtdWithGroup.Where(m => m.Prod.LoomNo == loomNoStr).Select(m => m.Prod).ToList();
                        var mtdRunningLoomRecords = mtdLoomRecords.Where(m => (m.ProductionMeters ?? 0) > 0).ToList();

                        var loomDetail = new TestingGroupDetailDto
                        {
                            GroupName = groupName,
                            Date = targetDate,
                            Shift = s,
                            LoomNo = loomNoStr,
                            SortNo = x.Prod.SortNo ?? "",
                            TotalLooms = 1,
                            RunningLooms = (x.Prod.ProductionMeters ?? 0) > 0 ? 1 : 0,
                            AvgRPM = (decimal)(x.Prod.RPM ?? 0),
                            ActualProduction = Math.Round(x.Prod.ProductionMeters ?? 0, 2),
                            AvgEPI = (decimal)(x.Prod.EPI ?? 0),
                            AvgPPI = (decimal)(x.Prod.PPI ?? 0),

                            // MTD Stats
                            MtdActualProduction = Math.Round(mtdLoomRecords.Sum(m => m.ProductionMeters ?? 0), 2),
                            MtdAvgRPM = mtdRunningLoomRecords.Any() ? (decimal)Math.Round(mtdRunningLoomRecords.Average(m => (double)(m.RPM ?? 0)), 2) : 0,
                            MtdAvgEPI = mtdRunningLoomRecords.Any() ? (decimal)Math.Round(mtdRunningLoomRecords.Average(m => (double)(m.EPI ?? 0)), 2) : 0,
                            MtdAvgPPI = mtdRunningLoomRecords.Any() ? (decimal)Math.Round(mtdRunningLoomRecords.Average(m => (double)(m.PPI ?? 0)), 2) : 0
                        };

                        // Today Calculations
                        if (loomDetail.AvgPPI > 1.25m && loomDetail.RunningLooms > 0)
                        {
                            double rawCalculatedProductionToday = 0;
                            if (calcProdFormula != null)
                            {
                                rawCalculatedProductionToday = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                                {
                                    { "AvgRPM", (double)loomDetail.AvgRPM },
                                    { "LoomCount", 1.0 },
                                    { "AvgPPI", (double)loomDetail.AvgPPI }
                                });
                                loomDetail.CalculatedProduction = (decimal)Math.Round(rawCalculatedProductionToday, 2, MidpointRounding.AwayFromZero);
                            }

                            if (effFormula != null && loomDetail.CalculatedProduction > 0)
                            {
                                loomDetail.Efficiency = (decimal)Math.Round(_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                                {
                                    { "Production", (double)loomDetail.ActualProduction },
                                    { "CalculatedProduction", (double)loomDetail.CalculatedProduction }
                                }), 2, MidpointRounding.AwayFromZero);
                            }

                            loomDetail.Steps.Add(new CalculationStepDto
                            {
                                Number = 1,
                                Title = "Today Capacity (100%)",
                                Formula = calcProdFormula?.Expression ?? "(60 * 8 * RPM * 1) / (39.37 * (PPI - 1.25))",
                                Substitution = GetSubstitutionString(calcProdFormula?.Expression, new Dictionary<string, double> {
                                    { "AvgRPM", (double)loomDetail.AvgRPM },
                                    { "LoomCount", 1.0 },
                                    { "AvgPPI", (double)loomDetail.AvgPPI }
                                }),
                                Result = loomDetail.CalculatedProduction.ToString("N2") + " Mtrs",
                                Description = "Theoretical capacity for this specific loom and shift."
                            });
                        }

                        // MTD Calculations
                        if (loomDetail.MtdAvgPPI > 1.25m && mtdRunningLoomRecords.Any())
                        {
                            double rawCalculatedProductionMtd = 0;
                            if (calcProdFormula != null)
                            {
                                rawCalculatedProductionMtd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                                {
                                    { "AvgRPM", (double)loomDetail.MtdAvgRPM },
                                    { "LoomCount", (double)mtdLoomRecords.Count }, // MTD calc uses total shift count? Or just 1? Usually MTD capacity is sum of daily capacities.
                                    { "AvgPPI", (double)loomDetail.MtdAvgPPI }
                                });
                                loomDetail.MtdCalculatedProduction = (decimal)Math.Round(rawCalculatedProductionMtd, 2, MidpointRounding.AwayFromZero);
                            }

                            if (effFormula != null && loomDetail.MtdCalculatedProduction > 0)
                            {
                                loomDetail.MtdEfficiency = (decimal)Math.Round(_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                                {
                                    { "Production", (double)loomDetail.MtdActualProduction },
                                    { "CalculatedProduction", (double)loomDetail.MtdCalculatedProduction }
                                }), 2, MidpointRounding.AwayFromZero);
                            }

                            loomDetail.Steps.Add(new CalculationStepDto
                            {
                                Number = 101,
                                Title = "MTD Capacity (100%)",
                                Formula = calcProdFormula?.Expression ?? "Sum of Daily Capacities",
                                Substitution = GetSubstitutionString(calcProdFormula?.Expression, new Dictionary<string, double> {
                                    { "AvgRPM", (double)loomDetail.MtdAvgRPM },
                                    { "LoomCount", (double)mtdLoomRecords.Count },
                                    { "AvgPPI", (double)loomDetail.MtdAvgPPI }
                                }),
                                Result = loomDetail.MtdCalculatedProduction.ToString("N2") + " Mtrs",
                                Description = "MTD theoretical capacity for this loom."
                            });
                        }

                        result.LoomDetails.Add(loomDetail);
                    }

                    var mtdGroupShiftRecords = mtdWithGroup.Where(x => x.GroupName == groupName && x.Prod.ShiftName == s).ToList();
                    var mtdRunningLoomsList = mtdGroupShiftRecords.Where(x => (x.Prod.ProductionMeters ?? 0) > 0).ToList();

                    var detail = new TestingGroupDetailDto
                    {
                        GroupName = groupName,
                        Date = targetDate,
                        Shift = s,
                        LoomNo = "Shift Summary",
                        SortNo = "Multiple",
                        TotalLooms = groupTotalLooms,
                        RunningLooms = runningLoomsList.Count,
                        AvgRPM = runningLoomsList.Any() ? (decimal)Math.Round(runningLoomsList.Average(x => (double)(x.Prod.RPM ?? 0)), 2) : 0,
                        ActualProduction = Math.Round(shiftRecords.Sum(x => x.Prod.ProductionMeters ?? 0), 2),

                        // MTD
                        MtdActualProduction = Math.Round(mtdGroupShiftRecords.Sum(x => x.Prod.ProductionMeters ?? 0), 2),
                        MtdAvgRPM = mtdRunningLoomsList.Any() ? (decimal)Math.Round(mtdRunningLoomsList.Average(x => (double)(x.Prod.RPM ?? 0)), 2) : 0
                    };

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 1,
                        Title = "Shift Context",
                        Formula = "Data grouped by Date + Group + Shift",
                        Substitution = $"Group: {groupName}, Shift: {s}",
                        Result = $"{shiftRecords.Count} Machine Records",
                        Description = "Aggregated all production records for this shift."
                    });

                    // Today Average Settings
                    decimal totalEpi = runningLoomsList.Sum(l => l.Prod.EPI ?? 0);
                    decimal totalPpi = runningLoomsList.Sum(l => l.Prod.PPI ?? 0);
                    int statusCount = runningLoomsList.Count(l => (l.Prod.EPI ?? 0) > 0 || (l.Prod.PPI ?? 0) > 0);
                    detail.AvgEPI = statusCount > 0 ? Math.Round(totalEpi / statusCount, 2) : 0;
                    detail.AvgPPI = statusCount > 0 ? Math.Round(totalPpi / statusCount, 2) : 0;

                    // MTD Average Settings
                    decimal mtdTotalEpi = mtdRunningLoomsList.Sum(l => l.Prod.EPI ?? 0);
                    decimal mtdTotalPpi = mtdRunningLoomsList.Sum(l => l.Prod.PPI ?? 0);
                    int mtdStatusCount = mtdRunningLoomsList.Count(l => (l.Prod.EPI ?? 0) > 0 || (l.Prod.PPI ?? 0) > 0);
                    detail.MtdAvgEPI = mtdStatusCount > 0 ? Math.Round(mtdTotalEpi / mtdStatusCount, 2) : 0;
                    detail.MtdAvgPPI = mtdStatusCount > 0 ? Math.Round(mtdTotalPpi / mtdStatusCount, 2) : 0;

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 2,
                        Title = "Running Looms & Avg RPM",
                        Formula = "Count(ProductionMeters > 0) | Avg(RPM of running looms)",
                        Substitution = $"Found {detail.RunningLooms} running looms out of {shiftRecords.Count} total records",
                        Result = $"Running: {detail.RunningLooms} | Avg RPM: {detail.AvgRPM:N2}",
                        Description = "Only looms with ProductionMeters > 0 are counted as 'running' for capacity calculation. This matches the GroupWise Report filter."
                    });

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 3,
                        Title = "Average Settings (EPI / PPI)",
                        Formula = "Sum(PPI or EPI of running looms with valid settings) / Count",
                        Substitution = $"Sum PPI: {totalPpi:N2} / {statusCount} looms | Sum EPI: {totalEpi:N2} / {statusCount} looms",
                        Result = $"Avg PPI: {detail.AvgPPI:N2} | Avg EPI: {detail.AvgEPI:N2}",
                        Description = "Average pick density (PPI) and end density (EPI). Only looms where EPI>0 or PPI>0 count toward this average."
                    });

                    if (detail.AvgPPI > 1.25m && detail.RunningLooms > 0)
                    {
                        if (calcProdFormula != null)
                        {
                            var calcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                            {
                                { "AvgRPM", (double)detail.AvgRPM },
                                { "LoomCount", (double)detail.RunningLooms },
                                { "AvgPPI", (double)detail.AvgPPI }
                            });
                            detail.CalculatedProduction = (decimal)Math.Round(calcProd, 2, MidpointRounding.AwayFromZero);
                        }

                        detail.Steps.Add(new CalculationStepDto
                        {
                            Number = 4,
                            Title = "Theoretical Capacity (100%)",
                            Formula = calcProdFormula?.Expression ?? "(60 * 8 * AvgRPM * LoomCount) / (39.37 * (AvgPPI - 1.25))",
                            Substitution = GetSubstitutionString(calcProdFormula?.Expression, new Dictionary<string, double> {
                                { "AvgRPM", (double)detail.AvgRPM },
                                { "LoomCount", (double)detail.RunningLooms },
                                { "AvgPPI", (double)detail.AvgPPI }
                            }),
                            Result = detail.CalculatedProduction.ToString("N2") + " Meters",
                            Description = "100% capacity at current machine settings. This is identical to the formula used in the main GroupWise Report."
                        });

                        if (detail.CalculatedProduction > 0)
                        {
                            detail.Efficiency = (decimal)Math.Round(_formulaService.Evaluate(effFormula?.Expression ?? "(Production/CalculatedProduction)*100", new Dictionary<string, double>
                            {
                                { "Production", (double)detail.ActualProduction },
                                { "CalculatedProduction", (double)detail.CalculatedProduction }
                            }), 2, MidpointRounding.AwayFromZero);

                            detail.Steps.Add(new CalculationStepDto
                            {
                                Number = 5,
                                Title = "Shift Efficiency",
                                Formula = effFormula?.Expression ?? "(Production / CalculatedProduction) * 100",
                                Substitution = GetSubstitutionString(effFormula?.Expression, new Dictionary<string, double> {
                                    { "Production", (double)detail.ActualProduction },
                                    { "CalculatedProduction", (double)detail.CalculatedProduction }
                                }),
                                Result = detail.Efficiency.ToString("N2") + "%",
                                Description = "Actual production as % of theoretical capacity. This value should match Shift Efficiency shown in the GroupWise Report."
                            });
                        }
                    }
                    else
                    {
                        detail.Validations.Add(new ValidationMessageDto
                        {
                            Type = detail.RunningLooms == 0 ? "Warning" : "Error",
                            Message = detail.RunningLooms == 0
                                ? $"No running looms for Shift {s} in group {groupName}. Capacity and efficiency cannot be calculated."
                                : $"Avg PPI ({detail.AvgPPI:N2}) must be > 1.25 for the capacity formula to work."
                        });
                    }

                    if (detail.MtdAvgPPI > 1.25m && mtdRunningLoomsList.Any())
                    {
                        if (calcProdFormula != null)
                        {
                            // Shift-wise MTD Calc Prod is the sum of daily calc prods, 
                            // but for testing display we show the aggregate calculation.
                            var mtdCalcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                            {
                                { "AvgRPM", (double)detail.MtdAvgRPM },
                                { "LoomCount", (double)mtdGroupShiftRecords.Count },
                                { "AvgPPI", (double)detail.MtdAvgPPI }
                            });
                            detail.MtdCalculatedProduction = (decimal)Math.Round(mtdCalcProd, 2, MidpointRounding.AwayFromZero);
                        }

                        if (detail.MtdCalculatedProduction > 0)
                        {
                            detail.MtdEfficiency = (decimal)Math.Round(_formulaService.Evaluate(effFormula?.Expression ?? "(Production/CalculatedProduction)*100", new Dictionary<string, double>
                            {
                                { "Production", (double)detail.MtdActualProduction },
                                { "CalculatedProduction", (double)detail.MtdCalculatedProduction }
                            }), 2, MidpointRounding.AwayFromZero);
                        }
                    }

                    shiftDetails.Add(detail);
                    result.Groups.Add(detail);
                }

                // Append the Group Average Row
                if (shiftDetails.Any())
                {
                    // Only average shifts that have production (matches real GroupWise report logic: 'runToday' filter)
                    var activeShifts = shiftDetails.Where(sd => sd.RunningLooms > 0 || sd.CalculatedProduction > 0).ToList();
                    var allShiftsForSums = shiftDetails; // Sums include all shifts for production totals

                    var groupAvgDetail = new TestingGroupDetailDto
                    {
                        GroupName = groupName,
                        Date = targetDate,
                        Shift = "All",
                        LoomNo = "Group Average",
                        SortNo = "Multiple",
                        TotalLooms = groupTotalLooms,
                        RunningLooms = (int)Math.Round((activeShifts.Any() ? activeShifts.Average(sd => (double)sd.RunningLooms) : 0)),
                        AvgRPM = activeShifts.Any() ? Math.Round(activeShifts.Average(sd => sd.AvgRPM), 2) : 0,
                        ActualProduction = Math.Round(allShiftsForSums.Sum(sd => sd.ActualProduction), 2),
                        AvgEPI = activeShifts.Any() ? Math.Round(activeShifts.Average(sd => sd.AvgEPI), 2) : 0,
                        AvgPPI = activeShifts.Any() ? Math.Round(activeShifts.Average(sd => sd.AvgPPI), 2) : 0,
                        CalculatedProduction = Math.Round(allShiftsForSums.Sum(sd => sd.CalculatedProduction), 2),
                        Efficiency = activeShifts.Any() ? Math.Round(activeShifts.Average(sd => sd.Efficiency), 2) : 0,

                        // MTD
                        MtdActualProduction = Math.Round(allShiftsForSums.Sum(sd => sd.MtdActualProduction), 2),
                        MtdAvgRPM = activeShifts.Any() ? Math.Round(activeShifts.Average(sd => sd.MtdAvgRPM), 2) : 0,
                        MtdAvgEPI = activeShifts.Any() ? Math.Round(activeShifts.Average(sd => sd.MtdAvgEPI), 2) : 0,
                        MtdAvgPPI = activeShifts.Any() ? Math.Round(activeShifts.Average(sd => sd.MtdAvgPPI), 2) : 0,
                        MtdCalculatedProduction = Math.Round(allShiftsForSums.Sum(sd => sd.MtdCalculatedProduction), 2),
                        MtdEfficiency = activeShifts.Any() ? Math.Round(activeShifts.Average(sd => sd.MtdEfficiency), 2) : 0
                    };

                    groupAvgDetail.Steps.Add(new CalculationStepDto
                    {
                        Number = 1,
                        Title = "Group Average Efficiency",
                        Formula = "Average(Shift Efficiencies) — only active shifts counted",
                        Substitution = activeShifts.Any()
                            ? "(" + string.Join(" + ", activeShifts.Select(sd => $"{sd.Shift}:{sd.Efficiency:N2}%")) + $") / {activeShifts.Count}"
                            : "No active shifts",
                        Result = groupAvgDetail.Efficiency.ToString("N2") + "%",
                        Description = $"Average of the {activeShifts.Count} active shift efficiencies. Shifts with no running looms are excluded (matches GroupWise Report logic)."
                    });

                    // Raw averages for plant weighting
                    groupRawAverages.Add(groupName, new
                    {
                        rawAvgPickToday = activeShifts.Any() ? (double)activeShifts.Average(sd => sd.AvgPPI) : 0.0,
                        rawAvgEpiToday = activeShifts.Any() ? (double)activeShifts.Average(sd => sd.AvgEPI) : 0.0,
                        rawAvgRpmToday = activeShifts.Any() ? (double)activeShifts.Average(sd => sd.AvgRPM) : 0.0,
                        rawMtdPick = activeShifts.Any() ? (double)activeShifts.Average(sd => sd.MtdAvgPPI) : 0.0,
                        rawMtdEpi = activeShifts.Any() ? (double)activeShifts.Average(sd => sd.MtdAvgEPI) : 0.0,
                        rawMtdRpm = activeShifts.Any() ? (double)activeShifts.Average(sd => sd.MtdAvgRPM) : 0.0
                    });

                    result.Groups.Add(groupAvgDetail);
                }
            }

            // --- NEW: Calculate Shift Summaries for Global Average ---
            foreach (var s in new[] { "A", "B", "C" })
            {
                var sDetails = result.Groups.Where(d => d.Shift == s).ToList();
                if (!sDetails.Any()) continue;

                var sActualToday = sDetails.Sum(d => d.ActualProduction);
                var sActualMtd = sDetails.Sum(d => d.MtdActualProduction);
                var sRunningLooms = sDetails.Sum(d => d.RunningLooms);

                // Shift Aggregate Efficiency - Weighted by Running Looms
                var sWeightedEffRaw = sDetails.Sum(d => d.RunningLooms * d.Efficiency);
                var sEffToday = sRunningLooms > 0 ? Math.Round(sWeightedEffRaw / sRunningLooms, 2, MidpointRounding.AwayFromZero) : 0m;

                var sWeightedEffMtdRaw = sDetails.Sum(d => d.RunningLooms * d.MtdEfficiency);
                var sEffMtd = sRunningLooms > 0 ? Math.Round(sWeightedEffMtdRaw / sRunningLooms, 2, MidpointRounding.AwayFromZero) : 0m;

                var shiftSummary = new TestingGroupDetailDto
                {
                    GroupName = "Plant Total",
                    Shift = s,
                    LoomNo = "Shift Summary",
                    ActualProduction = sActualToday,
                    MtdActualProduction = sActualMtd,
                    Efficiency = sEffToday,
                    MtdEfficiency = sEffMtd
                };

                // Detailed Steps for Shift Summary
                shiftSummary.Steps.Add(new CalculationStepDto
                {
                    Number = 1,
                    Title = $"Shift {s} Total Production (Today)",
                    Formula = "Sum(Group Production)",
                    Substitution = string.Join(" + ", sDetails.Select(d => d.ActualProduction.ToString("N2"))),
                    Result = sActualToday.ToString("N2")
                });
                shiftSummary.Steps.Add(new CalculationStepDto
                {
                    Number = 2,
                    Title = $"Shift {s} Weighted Efficiency (Today)",
                    Formula = "Σ(Group Runs * Group Eff) / Σ(Total Runs)",
                    Substitution = sRunningLooms > 0 ? "(" + string.Join(" + ", sDetails.Select(d => $"({d.RunningLooms} * {d.Efficiency})")) + ") / " + sRunningLooms : "N/A",
                    Result = sEffToday.ToString("N2") + "%"
                });
                shiftSummary.Steps.Add(new CalculationStepDto
                {
                    Number = 101,
                    Title = $"Shift {s} Total Production (MTD)",
                    Formula = "Sum(Group MTD Production)",
                    Substitution = string.Join(" + ", sDetails.Select(d => d.MtdActualProduction.ToString("N2"))),
                    Result = sActualMtd.ToString("N2")
                });
                shiftSummary.Steps.Add(new CalculationStepDto
                {
                    Number = 102,
                    Title = $"Shift {s} Weighted Efficiency (MTD)",
                    Formula = "Σ(Group Runs * Group MTD Eff) / Σ(Total Runs)",
                    Substitution = sRunningLooms > 0 ? "(" + string.Join(" + ", sDetails.Select(d => $"({d.RunningLooms} * {d.MtdEfficiency})")) + ") / " + sRunningLooms : "N/A",
                    Result = sEffMtd.ToString("N2") + "%"
                });

                result.ShiftSummaries.Add(shiftSummary);
            }

            // --- NEW: Calculate Plant Averages Audit ---
            var groupAverages = result.Groups.Where(g => g.Shift == "All").ToList();
            if (groupAverages.Any())
            {
                var pActualProd = groupAverages.Sum(g => g.ActualProduction);
                var pMtdActualProd = groupAverages.Sum(g => g.MtdActualProduction);

                // Helper for simple averages of active production records (matching the real GroupWise Report)
                Func<List<DailyProduction>, Func<DailyProduction, decimal?>, decimal> getPavg = (list, sel) =>
                    list.Any(p => (sel(p) ?? 0) > 0) ? (decimal)Math.Round(list.Where(p => (sel(p) ?? 0) > 0).Average(p => (double)sel(p)!.Value), 2, MidpointRounding.AwayFromZero) : 0m;

                var runT = prodWithGroup.Where(x => (x.Prod.ProductionMeters ?? 0) > 0).Select(x => x.Prod).ToList();
                var runM = mtdWithGroup.Where(x => (x.Prod.ProductionMeters ?? 0) > 0).Select(x => x.Prod).ToList();

                var pAvgRPM = getPavg(runT, p => p.RPM);
                var pAvgPPI = getPavg(runT, p => p.PPI);
                var pAvgEPI = getPavg(runT, p => p.EPI);

                var pMtdAvgRPM = getPavg(runM, p => p.RPM);
                var pMtdAvgPPI = getPavg(runM, p => p.PPI);
                var pMtdAvgEPI = getPavg(runM, p => p.EPI);

                // Grand Plant Efficiency: Average of the 3 shifts (A+B+C)/3 as per verification sheet
                var pEff = result.ShiftSummaries.Any() ? Math.Round(result.ShiftSummaries.Average(s => s.Efficiency), 2) : 0m;
                var pMtdEff = result.ShiftSummaries.Any() ? Math.Round(result.ShiftSummaries.Average(s => s.MtdEfficiency), 2) : 0m;

                var plantAvg = new TestingGroupDetailDto
                {
                    GroupName = "Plant Total",
                    Shift = "All",
                    LoomNo = "Plant Average",
                    ActualProduction = pActualProd,
                    AvgRPM = pAvgRPM,
                    AvgPPI = pAvgPPI,
                    AvgEPI = pAvgEPI,
                    Efficiency = pEff,

                    MtdActualProduction = pMtdActualProd,
                    MtdAvgRPM = pMtdAvgRPM,
                    MtdAvgPPI = pMtdAvgPPI,
                    MtdAvgEPI = pMtdAvgEPI,
                    MtdEfficiency = pMtdEff
                };

                // Total Pick Calculation
                double totalPick = 0;
                if (totalPickFormula != null)
                {
                    totalPick = _formulaService.Evaluate(totalPickFormula.Expression, new Dictionary<string, double>
                    {
                        { "Production", (double)plantAvg.ActualProduction },
                        { "AvgPick", (double)plantAvg.AvgPPI }
                    });
                }
                else
                {
                    totalPick = (double)plantAvg.ActualProduction * 39.37 * (double)plantAvg.AvgPPI;
                }

                // Total Pick MTD: Sum of daily total picks (matching the real Group-Wise report daily accumulation)
                double mtdTotalPick = 0;
                var mtdDates = mtdWithGroup.Select(x => x.Prod.ProductionDate).Distinct().OrderBy(d => d).ToList();
                foreach (var d in mtdDates)
                {
                    double dayTotalPick = 0;
                    if (d == targetDate)
                    {
                        dayTotalPick = totalPick;
                    }
                    else
                    {
                        var dayRecords = mtdWithGroup.Where(x => x.Prod.ProductionDate == d).Select(x => x.Prod).ToList();
                        var dayProd = dayRecords.Sum(p => p.ProductionMeters ?? 0);
                        var dayRun = dayRecords.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                        var dayAvgPick = dayRun.Any(p => (p.PPI ?? 0) > 0) ? (decimal)Math.Round(dayRun.Where(p => (p.PPI ?? 0) > 0).Average(p => (double)p.PPI!.Value), 2, MidpointRounding.AwayFromZero) : 0m;

                        if (totalPickFormula != null)
                        {
                            dayTotalPick = _formulaService.Evaluate(totalPickFormula.Expression, new Dictionary<string, double>
                            {
                                { "Production", (double)dayProd },
                                { "AvgPick", (double)dayAvgPick }
                            });
                        }
                        else
                        {
                            dayTotalPick = (double)dayProd * 39.37 * (double)dayAvgPick;
                        }
                    }
                    mtdTotalPick += dayTotalPick;
                }

                plantAvg.TotalPick = (decimal)Math.Round(totalPick, 2, MidpointRounding.AwayFromZero);
                plantAvg.MtdTotalPick = (decimal)Math.Round(mtdTotalPick, 2, MidpointRounding.AwayFromZero);

                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 1,
                    Title = "Grand Average Efficiency (Today)",
                    Formula = "(Shift A + Shift B + Shift C) / 3",
                    Substitution = "(" + string.Join(" + ", result.ShiftSummaries.Select(s => s.Efficiency.ToString("N2"))) + ") / 3",
                    Result = pEff.ToString("N2") + "%"
                });

                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 2,
                    Title = "Plant Average RPM (Today)",
                    Formula = "Average(RPM of running looms)",
                    Substitution = $"Avg of {runT.Count} running looms speed",
                    Result = pAvgRPM.ToString("N2")
                });

                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 3,
                    Title = "Plant Total Picks (Today)",
                    Formula = totalPickFormula?.Expression ?? "Production * 39.37 * Avg PPI",
                    Substitution = $"{pActualProd:N2} * 39.37 * {pAvgPPI:N2}",
                    Result = totalPick.ToString("N2")
                });

                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 101,
                    Title = "Grand Average Efficiency (MTD)",
                    Formula = "(Shift A MTD + B MTD + C MTD) / 3",
                    Substitution = "(" + string.Join(" + ", result.ShiftSummaries.Select(s => s.MtdEfficiency.ToString("N2"))) + ") / 3",
                    Result = pMtdEff.ToString("N2") + "%"
                });

                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 102,
                    Title = "Plant Average RPM (MTD)",
                    Formula = "Average(RPM of running looms in month)",
                    Substitution = $"Avg of {runM.Count} running loom records",
                    Result = pMtdAvgRPM.ToString("N2")
                });

                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 103,
                    Title = "Plant Total Picks (MTD)",
                    Formula = totalPickFormula?.Expression ?? "MtdProduction * 39.37 * Mtd Avg PPI",
                    Substitution = $"{pMtdActualProd:N2} * 39.37 * {pMtdAvgPPI:N2}",
                    Result = mtdTotalPick.ToString("N2")
                });

                result.PlantAverages.Add(plantAvg);
            }

            result.RawData.LoomGroups = loomGroups;
            result.RawData.ProductionRecords = prodData;

            return Ok(result);
        }

        [HttpGet("testing-group-wise/db-info")]
        [PeeVee.API.Attributes.PagePermission("Group Wise Report")]
        public async Task<IActionResult> GetTestingDbInfo()
        {
            return Ok(new
            {
                TotalReports = await _context.TestingGroupWiseReports.CountAsync(),
                LastDate = await _context.TestingGroupWiseReports.MaxAsync(r => (DateOnly?)r.ReportDate)
            });
        }

        [HttpGet("testing-eshed-jacquard")]
        [PeeVee.API.Attributes.PagePermission("Group Wise Report")]
        public async Task<ActionResult<TestingReportResultDto>> GetTestingEShedJacquardReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift)
        {
            var targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var targetShift = shift ?? "All";

            // Fetch LoomMaster for LoomType mapping
            var looms = await _context.LoomMaster.ToListAsync();
            var loomTypeLookup = looms.ToDictionary(l => l.LoomNo, l => l.LoomType ?? "Other");

            // Production Data (DailyProduction)
            var prodQuery = _context.DailyProduction.Where(p => p.ProductionDate == targetDate);
            if (targetShift != "All") prodQuery = prodQuery.Where(p => p.ShiftName == targetShift);
            var prodData = await prodQuery.ToListAsync();

            // Fetch Formulas
            var formulaNames = new[] { "CalculatedProduction", "Efficiency", "TotalPick" };
            var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, targetDate);
            var calcProdFormula = formulaMap["CalculatedProduction"];
            var effFormula = formulaMap["Efficiency"];
            var totalPickFormula = formulaMap["TotalPick"];

            var result = new TestingReportResultDto();

            var prodWithGroup = prodData
                .Select(p =>
                {
                    var type = loomTypeLookup.ContainsKey(p.LoomNo) ? loomTypeLookup[p.LoomNo] : "Other";
                    return new { Prod = p, GroupName = type };
                })
                .ToList();

            var groupsInProd = prodWithGroup.Select(x => x.GroupName).Distinct().OrderBy(g => g).ToList();

            foreach (var groupName in groupsInProd)
            {
                var groupRecords = prodWithGroup.Where(x => x.GroupName == groupName).ToList();
                var groupTotalLooms = looms.Count(l => (l.LoomType ?? "Other") == groupName);

                var groupShifts = groupRecords.Select(x => x.Prod.ShiftName).Distinct().OrderBy(s => s).ToList();
                var shiftDetails = new List<TestingGroupDetailDto>();

                foreach (var s in groupShifts)
                {
                    var shiftRecords = groupRecords.Where(x => x.Prod.ShiftName == s).ToList();
                    var runningLoomsList = shiftRecords.Where(x => (x.Prod.ProductionMeters ?? 0) > 0).ToList();

                    foreach (var x in shiftRecords)
                    {
                        var loomDetail = new TestingGroupDetailDto
                        {
                            GroupName = groupName,
                            Date = targetDate,
                            Shift = s,
                            LoomNo = x.Prod.LoomNo,
                            SortNo = x.Prod.SortNo ?? "",
                            TotalLooms = 1,
                            RunningLooms = (x.Prod.ProductionMeters ?? 0) > 0 ? 1 : 0,
                            AvgRPM = (decimal)(x.Prod.RPM ?? 0),
                            ActualProduction = Math.Round(x.Prod.ProductionMeters ?? 0, 2),
                            AvgEPI = (decimal)(x.Prod.EPI ?? 0),
                            AvgPPI = (decimal)(x.Prod.PPI ?? 0)
                        };

                        if (loomDetail.AvgPPI > 1.25m && loomDetail.RunningLooms > 0)
                        {
                            if (calcProdFormula != null)
                            {
                                var calcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                                {
                                    { "AvgRPM", (double)loomDetail.AvgRPM },
                                    { "LoomCount", 1.0 },
                                    { "AvgPPI", (double)loomDetail.AvgPPI }
                                });
                                loomDetail.CalculatedProduction = (decimal)Math.Round(calcProd, 2, MidpointRounding.AwayFromZero);
                            }

                            if (effFormula != null && loomDetail.CalculatedProduction > 0)
                            {
                                loomDetail.Efficiency = (decimal)Math.Round(_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                                {
                                    { "Production", (double)loomDetail.ActualProduction },
                                    { "CalculatedProduction", (double)loomDetail.CalculatedProduction }
                                }), 2, MidpointRounding.AwayFromZero);
                            }

                            // Steps 1 & 2 for individual loom
                            loomDetail.Steps.Add(new CalculationStepDto
                            {
                                Number = 1,
                                Title = "Loom Capacity (100%)",
                                Formula = calcProdFormula?.Expression ?? "(60 * 8 * RPM * 1) / (39.37 * (PPI - 1.25))",
                                Substitution = GetSubstitutionString(calcProdFormula?.Expression, new Dictionary<string, double> {
                                    { "AvgRPM", (double)loomDetail.AvgRPM },
                                    { "LoomCount", 1.0 },
                                    { "AvgPPI", (double)loomDetail.AvgPPI }
                                }),
                                Result = loomDetail.CalculatedProduction.ToString("N2") + " Mtrs",
                                Description = "Theoretical capacity for this specific loom and shift."
                            });

                            loomDetail.Steps.Add(new CalculationStepDto
                            {
                                Number = 2,
                                Title = "Loom Efficiency",
                                Formula = effFormula?.Expression ?? "(Actual / Capacity) * 100",
                                Substitution = GetSubstitutionString(effFormula?.Expression, new Dictionary<string, double> {
                                    { "Production", (double)loomDetail.ActualProduction },
                                    { "CalculatedProduction", (double)loomDetail.CalculatedProduction }
                                }),
                                Result = loomDetail.Efficiency.ToString("N2") + "%",
                                Description = "Performance of this specific loom."
                            });
                        }
                        result.LoomDetails.Add(loomDetail);
                    }

                    var detail = new TestingGroupDetailDto
                    {
                        GroupName = groupName,
                        Date = targetDate,
                        Shift = s,
                        LoomNo = "Shift Summary",
                        SortNo = "Multiple",
                        TotalLooms = groupTotalLooms,
                        RunningLooms = runningLoomsList.Count,
                        AvgRPM = runningLoomsList.Any() ? (decimal)Math.Round(runningLoomsList.Average(x => (double)(x.Prod.RPM ?? 0)), 2) : 0,
                        ActualProduction = Math.Round(shiftRecords.Sum(x => x.Prod.ProductionMeters ?? 0), 2)
                    };

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 1,
                        Title = "Shift Context",
                        Formula = "Data grouped by Date + LoomType + Shift",
                        Substitution = $"Type: {groupName}, Shift: {s}",
                        Result = $"{shiftRecords.Count} Machine Records",
                        Description = "Aggregated all production records for this loom type."
                    });

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 2,
                        Title = "Running Looms & Avg RPM",
                        Formula = "Count(ProductionMeters > 0)",
                        Substitution = $"Found {detail.RunningLooms} running looms",
                        Result = $"Avg RPM: {detail.AvgRPM}",
                        Description = "Identified actively running looms and their average speed."
                    });


                    // Today Average Settings
                    decimal totalEpi = runningLoomsList.Sum(l => l.Prod.EPI ?? 0);
                    decimal totalPpi = runningLoomsList.Sum(l => l.Prod.PPI ?? 0);
                    int statusCount = runningLoomsList.Count(l => (l.Prod.EPI ?? 0) > 0 || (l.Prod.PPI ?? 0) > 0);
                    detail.AvgEPI = statusCount > 0 ? Math.Round(totalEpi / statusCount, 2) : 0;
                    detail.AvgPPI = statusCount > 0 ? Math.Round(totalPpi / statusCount, 2) : 0;

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 2,
                        Title = "Running Looms & Avg RPM",
                        Formula = "Count(ProductionMeters > 0) | Avg(RPM of running looms)",
                        Substitution = $"Found {detail.RunningLooms} running looms out of {shiftRecords.Count} records",
                        Result = $"Running: {detail.RunningLooms} | Avg RPM: {detail.AvgRPM:N2}",
                        Description = "Only looms with ProductionMeters > 0 are counted as 'running' for capacity calculation."
                    });

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 3,
                        Title = "Average Settings (EPI / PPI)",
                        Formula = "Sum(EPI or PPI of running looms with valid settings) / Count",
                        Substitution = $"Sum PPI: {totalPpi:N2} / {statusCount} looms | Sum EPI: {totalEpi:N2} / {statusCount} looms",
                        Result = $"Avg PPI: {detail.AvgPPI:N2} | Avg EPI: {detail.AvgEPI:N2}",
                        Description = "Average Pick density (PPI) and End density (EPI) for the running looms in this shift. Used in capacity formula."
                    });

                    if (detail.AvgPPI > 1.25m && detail.RunningLooms > 0)
                    {
                        if (calcProdFormula != null)
                        {
                            var calcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                            {
                                { "AvgRPM", (double)detail.AvgRPM },
                                { "LoomCount", (double)detail.RunningLooms },
                                { "AvgPPI", (double)detail.AvgPPI }
                            });
                            detail.CalculatedProduction = (decimal)Math.Round(calcProd, 2, MidpointRounding.AwayFromZero);
                        }

                        detail.Steps.Add(new CalculationStepDto
                        {
                            Number = 4,
                            Title = "Theoretical Capacity (100%)",
                            Formula = calcProdFormula?.Expression ?? "(60 * 8 * AvgRPM * LoomCount) / (39.37 * (AvgPPI - 1.25))",
                            Substitution = GetSubstitutionString(calcProdFormula?.Expression, new Dictionary<string, double> {
                                { "AvgRPM", (double)detail.AvgRPM },
                                { "LoomCount", (double)detail.RunningLooms },
                                { "AvgPPI", (double)detail.AvgPPI }
                            }),
                            Result = detail.CalculatedProduction.ToString("N2") + " Meters",
                            Description = "Theoretical 100% capacity based on RPM, running loom count, and avg PPI. This is the denominator for efficiency."
                        });

                        if (detail.CalculatedProduction > 0)
                        {
                            detail.Efficiency = (decimal)Math.Round(_formulaService.Evaluate(effFormula?.Expression ?? "(Production/CalculatedProduction)*100", new Dictionary<string, double>
                            {
                                { "Production", (double)detail.ActualProduction },
                                { "CalculatedProduction", (double)detail.CalculatedProduction }
                            }), 2, MidpointRounding.AwayFromZero);

                            detail.Steps.Add(new CalculationStepDto
                            {
                                Number = 5,
                                Title = "Shift Efficiency",
                                Formula = effFormula?.Expression ?? "(Production / CalculatedProduction) * 100",
                                Substitution = GetSubstitutionString(effFormula?.Expression, new Dictionary<string, double> {
                                    { "Production", (double)detail.ActualProduction },
                                    { "CalculatedProduction", (double)detail.CalculatedProduction }
                                }),
                                Result = detail.Efficiency.ToString("N2") + "%",
                                Description = "Actual production as a percentage of theoretical capacity. Matches the GroupWise Report formula exactly."
                            });
                        }
                    }
                    else
                    {
                        detail.Validations.Add(new ValidationMessageDto
                        {
                            Type = detail.RunningLooms == 0 ? "Warning" : "Error",
                            Message = detail.RunningLooms == 0
                                ? $"No running looms for Shift {s} in group {groupName}. Efficiency cannot be calculated."
                                : $"Avg PPI ({detail.AvgPPI}) is not > 1.25. Capacity formula requires PPI > 1.25 to avoid division issues."
                        });
                    }

                    shiftDetails.Add(detail);
                    result.Groups.Add(detail);
                    // Append the Group Average Row
                    if (shiftDetails.Any())
                    {
                        var groupAvgDetail = new TestingGroupDetailDto
                        {
                            GroupName = groupName,
                            Date = targetDate,
                            Shift = "All",
                            LoomNo = "Group Average",
                            SortNo = "Multiple",
                            TotalLooms = groupTotalLooms,
                            RunningLooms = (int)Math.Round(shiftDetails.Average(sd => (double)sd.RunningLooms)),
                            AvgRPM = Math.Round(shiftDetails.Average(sd => sd.AvgRPM), 2),
                            ActualProduction = Math.Round(shiftDetails.Sum(sd => sd.ActualProduction), 2),
                            AvgEPI = Math.Round(shiftDetails.Average(sd => sd.AvgEPI), 2),
                            AvgPPI = Math.Round(shiftDetails.Average(sd => sd.AvgPPI), 2),
                            CalculatedProduction = Math.Round(shiftDetails.Sum(sd => sd.CalculatedProduction), 2),
                            Efficiency = Math.Round(shiftDetails.Average(sd => sd.Efficiency), 2)
                        };

                        groupAvgDetail.Steps.Add(new CalculationStepDto
                        {
                            Number = 1,
                            Title = "Group Average Efficiency",
                            Formula = "Average(Shift A Eff, Shift B Eff, Shift C Eff)",
                            Substitution = "(" + string.Join(" + ", shiftDetails.Select(sd => sd.Efficiency)) + $") / {shiftDetails.Count}",
                            Result = groupAvgDetail.Efficiency.ToString("N2") + "%",
                            Description = "The overall group efficiency is the mathematical average of the calculated shift efficiencies."
                        });

                        result.Groups.Add(groupAvgDetail);
                    }
                }

                // Shift Summaries & Plant Averages logic (Synchronized with weighted-average production model)
                var allShiftDetails = result.Groups.Where(g => g.Shift != "All").ToList();
                foreach (var s in new[] { "A", "B", "C" })
                {
                    var sDetails = allShiftDetails.Where(d => d.Shift == s).ToList();
                    if (!sDetails.Any()) continue;

                    var sActualProd = sDetails.Sum(d => d.ActualProduction);
                    var sCalcProd = sDetails.Sum(d => d.CalculatedProduction);
                    var sRunningLooms = sDetails.Sum(d => d.RunningLooms);

                    // Shift Aggregate Efficiency - Weighted by Running Looms
                    var sWeightedEffRaw = sDetails.Sum(d => d.RunningLooms * d.Efficiency);
                    var sEff = sRunningLooms > 0 ? Math.Round(sWeightedEffRaw / sRunningLooms, 2, MidpointRounding.AwayFromZero) : 0m;

                    var shiftSummary = new TestingGroupDetailDto
                    {
                        GroupName = "Plant Total",
                        Shift = s,
                        LoomNo = "Shift Summary",
                        SortNo = "All Types",
                        TotalLooms = sDetails.Sum(d => d.TotalLooms),
                        RunningLooms = sRunningLooms,
                        AvgRPM = sRunningLooms > 0 ? Math.Round(sDetails.Sum(d => d.RunningLooms * d.AvgRPM) / sRunningLooms, 2) : 0,
                        ActualProduction = sActualProd,
                        CalculatedProduction = sCalcProd,
                        Efficiency = sEff
                    };

                    shiftSummary.Steps.Add(new CalculationStepDto { Number = 1, Title = $"Shift {s} Total Production", Formula = "Sum(Actual)", Substitution = sActualProd.ToString("N2"), Result = sActualProd.ToString("N2") });
                    shiftSummary.Steps.Add(new CalculationStepDto { Number = 2, Title = $"Shift {s} Capacity Sum", Formula = "Sum(Capacity)", Substitution = sCalcProd.ToString("N2"), Result = sCalcProd.ToString("N2") });
                    shiftSummary.Steps.Add(new CalculationStepDto { Number = 3, Title = $"Shift {s} Weighted Efficiency", Formula = "Σ(Loom Run * Eff) / Σ(Total Run)", Substitution = $"({sWeightedEffRaw:N2}) / {sRunningLooms}", Result = sEff.ToString("N2") + "%" });
                    result.ShiftSummaries.Add(shiftSummary);
                }

                var groupAverages = result.Groups.Where(g => g.Shift == "All").ToList();
                if (groupAverages.Any())
                {
                    var pActualProd = groupAverages.Sum(g => g.ActualProduction);
                    var pCalcProd = groupAverages.Sum(g => g.CalculatedProduction);
                    var plantTotalRun = groupAverages.Sum(g => g.RunningLooms);

                    // Weighted Parameters
                    var pAvgRPM = plantTotalRun > 0 ? Math.Round(groupAverages.Sum(g => g.RunningLooms * g.AvgRPM) / plantTotalRun, 2) : 0;
                    var pAvgPPIWeighted = plantTotalRun > 0 ? Math.Round(groupAverages.Sum(g => g.RunningLooms * g.AvgPPI) / plantTotalRun, 2) : 0;
                    var pSimpleAvgPPI = groupAverages.Any() ? Math.Round(groupAverages.Average(g => (double)g.AvgPPI), 2) : 0;

                    // Grand Plant Efficiency: (A+B+C)/3
                    var pEff = result.ShiftSummaries.Any() ? Math.Round(result.ShiftSummaries.Average(s => s.Efficiency), 2) : 0m;

                    var plantAvg = new TestingGroupDetailDto
                    {
                        GroupName = "Plant Total",
                        Shift = "All",
                        LoomNo = "Plant Average",
                        ActualProduction = pActualProd,
                        CalculatedProduction = pCalcProd,
                        Efficiency = pEff,
                        AvgRPM = pAvgRPM,
                        AvgPPI = pAvgPPIWeighted
                    };

                    plantAvg.Steps.Add(new CalculationStepDto { Number = 1, Title = "Plant Grand Total Efficiency", Formula = "(Shift A + B + C) / 3", Result = pEff.ToString("N2") + "%" });
                    plantAvg.Steps.Add(new CalculationStepDto { Number = 2, Title = "Plant Weighted RPM", Formula = "Σ(Run * RPM) / ΣRun", Result = pAvgRPM.ToString("N2") });

                    // Total Pick
                    double totalPick = 0;
                    if (totalPickFormula != null)
                    {
                        totalPick = _formulaService.Evaluate(totalPickFormula.Expression, new Dictionary<string, double>
                    {
                        { "Production", (double)pActualProd },
                        { "AvgPick", (double)pSimpleAvgPPI }
                    });
                    }
                    else
                    {
                        totalPick = (double)pActualProd * 39.37 * (double)pSimpleAvgPPI;
                    }
                    plantAvg.TotalPick = (decimal)Math.Round(totalPick, 2, MidpointRounding.AwayFromZero);
                    plantAvg.Steps.Add(new CalculationStepDto { Number = 3, Title = "Plant Total Picks (Simple PPI)", Formula = "Production * 39.37 * Simple Avg PPI", Result = totalPick.ToString("N2") });

                    result.PlantAverages.Add(plantAvg);
                }

                result.RawData.ProductionRecords = prodData;
            }
            return Ok(result);
        }

        private string GetSubstitutionString(string? expression, Dictionary<string, double> parameters)
        {
            if (string.IsNullOrEmpty(expression)) return "N/A";
            var sub = expression;
            // Handle constants or hardcoded parameters that might vary slightly in case
            foreach (var p in parameters.OrderByDescending(x => x.Key.Length))
            {
                // Simple replacement using CultureInfo to handle decimal point consistently
                sub = sub.Replace(p.Key, p.Value.ToString(System.Globalization.CultureInfo.InvariantCulture));
            }
            return sub;
        }

        [HttpPost("testing-group-wise/save")]
        [PeeVee.API.Attributes.PagePermission("Group Wise Report")]
        public async Task<IActionResult> SaveTestingReport([FromBody] List<TestingGroupDetailDto> items)
        {
            if (items == null || !items.Any()) return BadRequest("No data to save.");

            var entities = items.Select(item => new TestingGroupWiseReport
            {
                ReportDate = item.Date,
                Shift = item.Shift,
                GroupName = item.GroupName,
                LoomNo = item.LoomNo,
                SortNo = item.SortNo,
                TotalLooms = item.TotalLooms,
                RunningLooms = item.RunningLooms,
                AvgRPM = item.AvgRPM,
                ActualProduction = item.ActualProduction,
                AvgEPI = item.AvgEPI,
                AvgPPI = item.AvgPPI,
                CalculatedProduction = item.CalculatedProduction,
                Efficiency = item.Efficiency,
                CreatedAt = DateTime.UtcNow
            }).ToList();

            await _context.TestingGroupWiseReports.AddRangeAsync(entities);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Create", $"Saved {entities.Count} audit records for Testing Group-Wise Report ({entities[0].ReportDate:yyyy-MM-dd})");

            return Ok(new { Message = "Testing Report Audit data saved successfully.", Count = entities.Count });
        }
    }
}
