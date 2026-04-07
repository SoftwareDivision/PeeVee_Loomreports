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



            // Pre-process loom ranges for quick lookup
            var groupLookup = new Dictionary<string, (string GroupName, int TotalLooms, List<int> LoomNos)>();
            foreach (var group in loomGroups)
            {
                var nos = ParseLoomRanges(group.LoomRanges);
                groupLookup[group.GroupName] = (group.GroupName, nos.Count, nos);
            }

            var result = new TestingReportResultDto();
            
            var prodWithGroup = prodData
                .Select(p => {
                    var loomNo = int.TryParse(p.LoomNo, out var n) ? n : -1;
                    var groupInfo = groupLookup.Values.FirstOrDefault(g => g.LoomNos.Contains(loomNo));
                    return new { Prod = p, GroupName = groupInfo.GroupName ?? "Unassigned", TotalLooms = groupInfo.TotalLooms };
                })
                .Where(x => x.GroupName != "Unassigned")
                .ToList();

            var groupsInProd = prodWithGroup.Select(x => x.GroupName).Distinct().OrderBy(g => g).ToList();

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

                            loomDetail.Steps.Add(new CalculationStepDto
                            {
                                Number = 1, Title = "Loom Capacity (100%)",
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
                                Number = 2, Title = "Loom Efficiency",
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
                        LoomNo = "Shift Summary", // Keeping columns as requested
                        SortNo = "Multiple",
                        TotalLooms = groupTotalLooms,
                        RunningLooms = runningLoomsList.Count,
                        AvgRPM = runningLoomsList.Any() ? (decimal)Math.Round(runningLoomsList.Average(x => (double)(x.Prod.RPM ?? 0)), 2) : 0,
                        ActualProduction = Math.Round(shiftRecords.Sum(x => x.Prod.ProductionMeters ?? 0), 2)
                    };

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 1, Title = "Shift Context", 
                        Formula = "Data grouped by Date + Group + Shift", 
                        Substitution = $"Group: {groupName}, Shift: {s}", 
                        Result = $"{shiftRecords.Count} Machine Records",
                        Description = "Aggregated all production records for this shift."
                    });

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 2, Title = "Running Looms & Avg RPM", 
                        Formula = "Count(ProductionMeters > 0)", 
                        Substitution = $"Found {detail.RunningLooms} running looms", 
                        Result = $"Avg RPM: {detail.AvgRPM}",
                        Description = "Identified actively running looms and their average speed."
                    });

                    // EPI / PPI directly from DailyProduction for running looms
                    decimal totalEpi = runningLoomsList.Sum(l => l.Prod.EPI ?? 0);
                    decimal totalPpi = runningLoomsList.Sum(l => l.Prod.PPI ?? 0);
                    int statusCount = runningLoomsList.Count(l => (l.Prod.EPI ?? 0) > 0 || (l.Prod.PPI ?? 0) > 0);

                    detail.AvgEPI = statusCount > 0 ? Math.Round(totalEpi / statusCount, 2) : 0;
                    detail.AvgPPI = statusCount > 0 ? Math.Round(totalPpi / statusCount, 2) : 0;

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 3, Title = "Average Settings (EPI/PPI)",
                        Formula = "Sum(Running Looms Settings) / Count",
                        Substitution = $"Sum PPI: {totalPpi} / {statusCount} looms",
                        Result = $"Avg PPI: {detail.AvgPPI}",
                        Description = "The average Pick density for the running looms in this shift."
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
                            Number = 4, Title = "Theoretical Capacity (100%)",
                            Formula = calcProdFormula?.Expression ?? "(60 * 8 * AvgRPM * RunningLoomCount) / (39.37 * (AvgPPI - 1.25))",
                            Substitution = GetSubstitutionString(calcProdFormula?.Expression, new Dictionary<string, double> {
                                { "AvgRPM", (double)detail.AvgRPM },
                                { "LoomCount", (double)detail.RunningLooms },
                                { "AvgPPI", (double)detail.AvgPPI }
                            }),
                            Result = detail.CalculatedProduction.ToString("N2") + " Meters",
                            Description = "Shift-wise capacity based purely on the averages calculated above."
                        });

                        if (detail.CalculatedProduction > 0)
                        {
                            if (effFormula != null)
                            {
                                detail.Efficiency = (decimal)Math.Round(_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                                {
                                    { "Production", (double)detail.ActualProduction },
                                    { "CalculatedProduction", (double)detail.CalculatedProduction }
                                }), 2, MidpointRounding.AwayFromZero);
                            }
                            else
                            {
                                detail.Efficiency = Math.Round((detail.ActualProduction / detail.CalculatedProduction) * 100, 2, MidpointRounding.AwayFromZero);
                            }

                            detail.Steps.Add(new CalculationStepDto
                            {
                                Number = 5, Title = "Shift Efficiency",
                                Formula = effFormula?.Expression ?? "(Actual Meters / Theoretical Capacity) * 100",
                                Substitution = GetSubstitutionString(effFormula?.Expression, new Dictionary<string, double> {
                                    { "Production", (double)detail.ActualProduction },
                                    { "CalculatedProduction", (double)detail.CalculatedProduction }
                                }),
                                Result = detail.Efficiency.ToString("N2") + "%",
                                Description = "Final aggregated efficiency for this specific shift."
                            });
                        }
                    }
                    else
                    {
                        detail.Validations.Add(new ValidationMessageDto { Type = "Error", Message = $"Unable to calculate capacity. AvgPPI: {detail.AvgPPI}, Running Looms: {detail.RunningLooms}." });
                    }

                    shiftDetails.Add(detail);
                    result.Groups.Add(detail);
                }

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
                        Number = 1, Title = "Group Average Efficiency",
                        Formula = "Average(Shift A Eff, Shift B Eff, Shift C Eff)",
                        Substitution = "(" + string.Join(" + ", shiftDetails.Select(sd => sd.Efficiency)) + $") / {shiftDetails.Count}",
                        Result = groupAvgDetail.Efficiency.ToString("N2") + "%",
                        Description = "The overall group efficiency is the mathematical average of the calculated shift efficiencies."
                    });

                    result.Groups.Add(groupAvgDetail);
                }
            }
            
            // --- NEW: Calculate Shift Summaries Audit ---
            var allShiftDetails = result.Groups.Where(g => g.Shift != "All").ToList();
            foreach (var s in new[] { "A", "B", "C" })
            {
                var sDetails = allShiftDetails.Where(d => d.Shift == s).ToList();
                if (!sDetails.Any()) continue;

                    var sActualProd = sDetails.Sum(d => d.ActualProduction);
                    var sCalcProd = sDetails.Sum(d => d.CalculatedProduction);
                    var sRunningLooms = sDetails.Sum(d => d.RunningLooms);
                    
                    // Shift Aggregate Efficiency - Weighted by Running Looms: Σ(Loom Run * Eff) / Σ(Loom Run)
                    var sWeightedEffRaw = sDetails.Sum(d => d.RunningLooms * d.Efficiency);
                    var sEff = sRunningLooms > 0 ? Math.Round(sWeightedEffRaw / sRunningLooms, 2, MidpointRounding.AwayFromZero) : 0m;

                    // Shift Weighted RPM
                    var sWeightedRPM = sDetails.Sum(d => d.RunningLooms * d.AvgRPM);
                    var sAvgRPM = sRunningLooms > 0 ? Math.Round(sWeightedRPM / sRunningLooms, 2) : 0;

                    var shiftSummary = new TestingGroupDetailDto
                    {
                        GroupName = "Plant Total",
                        Shift = s,
                        LoomNo = "Shift Summary",
                        SortNo = "All Groups",
                        TotalLooms = sDetails.Sum(d => d.TotalLooms),
                        RunningLooms = sRunningLooms,
                        AvgRPM = sAvgRPM,
                        ActualProduction = sActualProd,
                        CalculatedProduction = sCalcProd,
                        Efficiency = sEff
                    };

                shiftSummary.Steps.Add(new CalculationStepDto
                {
                    Number = 1, Title = $"Shift {s} Total Production",
                    Formula = "Sum(Group Actual Production)",
                    Substitution = string.Join(" + ", sDetails.Select(d => d.ActualProduction.ToString("N2"))),
                    Result = shiftSummary.ActualProduction.ToString("N2") + " Mtrs",
                    Description = $"Total meters produced in Shift {s} across all groups."
                });

                shiftSummary.Steps.Add(new CalculationStepDto
                {
                    Number = 2, Title = $"Shift {s} Capacity Sum",
                    Formula = "Sum(Group Theoretical Capacities)",
                    Substitution = string.Join(" + ", sDetails.Select(d => d.CalculatedProduction.ToString("N2"))),
                    Result = shiftSummary.CalculatedProduction.ToString("N2") + " Mtrs",
                    Description = "The combined 100% theoretical capacity for this shift."
                });

                // Truncate substitution if too many groups to maintain UI readability
                var groupSubstitutions = sDetails.Select(d => $"({d.RunningLooms} * {d.Efficiency:N2}%)").ToList();
                var subStr = groupSubstitutions.Count > 6 
                    ? string.Join(" + ", groupSubstitutions.Take(6)) + " + ..." 
                    : string.Join(" + ", groupSubstitutions);

                shiftSummary.Steps.Add(new CalculationStepDto
                {
                    Number = 3, Title = $"Shift {s} Weighted Efficiency",
                    Formula = "Σ(Group Loom Run * Group Eff) / Σ(Total Shift Loom Run)",
                    Substitution = $"({subStr}) / {shiftSummary.RunningLooms}",
                    Result = shiftSummary.Efficiency.ToString("N2") + "%",
                    Description = $"Shift-wide performance calculated by giving more weight to groups with higher active loom counts."
                });

                result.ShiftSummaries.Add(shiftSummary);
            }

            // --- NEW: Calculate Plant Averages Audit ---
            var groupAverages = result.Groups.Where(g => g.Shift == "All").ToList();
            if (groupAverages.Any())
            {
                var pActualProd = groupAverages.Sum(g => g.ActualProduction);
                var pCalcProd = groupAverages.Sum(g => g.CalculatedProduction);
                var plantTotalRun = groupAverages.Sum(g => g.RunningLooms);

                // Weighted Parameters based on Total 3-Shift Loom Run
                var pAvgRPM = plantTotalRun > 0 ? Math.Round(groupAverages.Sum(g => g.RunningLooms * g.AvgRPM) / plantTotalRun, 2) : 0;
                var pAvgPPI = plantTotalRun > 0 ? Math.Round(groupAverages.Sum(g => g.RunningLooms * g.AvgPPI) / plantTotalRun, 2) : 0;
                var pAvgEPI = plantTotalRun > 0 ? Math.Round(groupAverages.Sum(g => g.RunningLooms * g.AvgEPI) / plantTotalRun, 2) : 0;

                // Grand Plant Efficiency: Average of the 3 shifts (A+B+C)/3 as per verification sheet
                var pEff = result.ShiftSummaries.Any() ? Math.Round(result.ShiftSummaries.Average(s => s.Efficiency), 2) : 0m;

                var plantAvg = new TestingGroupDetailDto
                {
                    GroupName = "Plant Total",
                    Shift = "All",
                    LoomNo = "Plant Average",
                    ActualProduction = pActualProd,
                    AvgRPM = pAvgRPM,
                    AvgPPI = pAvgPPI,
                    AvgEPI = pAvgEPI,
                    CalculatedProduction = pCalcProd,
                    Efficiency = pEff
                };

                // Truncate plant parameter substitutions
                var rpmSubs = groupAverages.Select(g => $"({g.RunningLooms} * {g.AvgRPM})").ToList();
                var ppiSubs = groupAverages.Select(g => $"({g.RunningLooms} * {g.AvgPPI})").ToList();

                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 1, Title = "Plant Weighted RPM",
                    Formula = "Σ(3-Shift Run * Group RPM) / Σ(Total Run)",
                    Substitution = (rpmSubs.Count > 6 ? string.Join(" + ", rpmSubs.Take(6)) + " + ..." : string.Join(" + ", rpmSubs)) + $" / {plantTotalRun}",
                    Result = plantAvg.AvgRPM.ToString("N2"),
                    Description = "Weighted machine speed based on the total production volume contribution of each group."
                });

                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 2, Title = "Plant Weighted PPI",
                    Formula = "Σ(3-Shift Run * Group PPI) / Σ(Total Run)",
                    Substitution = (ppiSubs.Count > 6 ? string.Join(" + ", ppiSubs.Take(6)) + " + ..." : string.Join(" + ", ppiSubs)) + $" / {plantTotalRun}",
                    Result = plantAvg.AvgPPI.ToString("N2"),
                    Description = "Weighted plant-wide pick density average."
                });

                // Total Pick Calculation: 39.37 * Production * PPI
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
                
                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 3, Title = "Plant Total Picks",
                    Formula = totalPickFormula?.Expression ?? "Total Actual Meters * 39.37 * Plant Avg PPI",
                    Substitution = GetSubstitutionString(totalPickFormula?.Expression, new Dictionary<string, double> {
                        { "Production", (double)plantAvg.ActualProduction },
                        { "AvgPick", (double)plantAvg.AvgPPI }
                    }),
                    Result = totalPick.ToString("N2"),
                    Description = "Total picks (interlacements) performed by all looms today."
                });

                result.PlantAverages.Add(plantAvg);
            }

            result.RawData.LoomGroups = loomGroups;
            result.RawData.ProductionRecords = prodData;

            return Ok(result);
        }

        [HttpPost("testing-group-wise/save")]
        [Microsoft.AspNetCore.Authorization.AllowAnonymous]
        [HttpGet("testing-group-wise/db-info")]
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
                .Select(p => {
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
                                Number = 1, Title = "Loom Capacity (100%)",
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
                                Number = 2, Title = "Loom Efficiency",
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
                        Number = 1, Title = "Shift Context", 
                        Formula = "Data grouped by Date + LoomType + Shift", 
                        Substitution = $"Type: {groupName}, Shift: {s}", 
                        Result = $"{shiftRecords.Count} Machine Records",
                        Description = "Aggregated all production records for this loom type."
                    });

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 2, Title = "Running Looms & Avg RPM", 
                        Formula = "Count(ProductionMeters > 0)", 
                        Substitution = $"Found {detail.RunningLooms} running looms", 
                        Result = $"Avg RPM: {detail.AvgRPM}",
                        Description = "Identified actively running looms and their average speed."
                    });

                    decimal totalEpi = runningLoomsList.Sum(l => l.Prod.EPI ?? 0);
                    decimal totalPpi = runningLoomsList.Sum(l => l.Prod.PPI ?? 0);
                    int statusCount = runningLoomsList.Count(l => (l.Prod.EPI ?? 0) > 0 || (l.Prod.PPI ?? 0) > 0);

                    detail.AvgEPI = statusCount > 0 ? Math.Round(totalEpi / statusCount, 2) : 0;
                    detail.AvgPPI = statusCount > 0 ? Math.Round(totalPpi / statusCount, 2) : 0;

                    detail.Steps.Add(new CalculationStepDto
                    {
                        Number = 3, Title = "Average Settings (EPI/PPI)",
                        Formula = "Sum(Running Looms Settings) / Count",
                        Substitution = $"Sum PPI: {totalPpi} / {statusCount} looms",
                        Result = $"Avg PPI: {detail.AvgPPI}",
                        Description = "The average Pick density for the running looms in this shift."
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
                            Number = 4, Title = "Theoretical Capacity (100%)",
                            Formula = calcProdFormula?.Expression ?? "(60 * 8 * AvgRPM * RunningLoomCount) / (39.37 * (AvgPPI - 1.25))",
                            Substitution = GetSubstitutionString(calcProdFormula?.Expression, new Dictionary<string, double> {
                                { "AvgRPM", (double)detail.AvgRPM },
                                { "LoomCount", (double)detail.RunningLooms },
                                { "AvgPPI", (double)detail.AvgPPI }
                            }),
                            Result = detail.CalculatedProduction.ToString("N2") + " Meters",
                            Description = "Shift-wise capacity based purely on the averages calculated above."
                        });

                        if (detail.CalculatedProduction > 0)
                        {
                            if (effFormula != null)
                            {
                                detail.Efficiency = (decimal)Math.Round(_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                                {
                                    { "Production", (double)detail.ActualProduction },
                                    { "CalculatedProduction", (double)detail.CalculatedProduction }
                                }), 2, MidpointRounding.AwayFromZero);
                            }
                            else
                            {
                                detail.Efficiency = Math.Round((detail.ActualProduction / detail.CalculatedProduction) * 100, 2, MidpointRounding.AwayFromZero);
                            }

                            detail.Steps.Add(new CalculationStepDto
                            {
                                Number = 5, Title = "Shift Efficiency",
                                Formula = effFormula?.Expression ?? "(Actual Meters / Theoretical Capacity) * 100",
                                Substitution = GetSubstitutionString(effFormula?.Expression, new Dictionary<string, double> {
                                    { "Production", (double)detail.ActualProduction },
                                    { "CalculatedProduction", (double)detail.CalculatedProduction }
                                }),
                                Result = detail.Efficiency.ToString("N2") + "%",
                                Description = "Final aggregated efficiency for this specific shift."
                            });
                        }
                    }
                    else
                    {
                        detail.Validations.Add(new ValidationMessageDto { Type = "Error", Message = $"Unable to calculate capacity. AvgPPI: {detail.AvgPPI}, Running Looms: {detail.RunningLooms}." });
                    }

                    shiftDetails.Add(detail);
                    result.Groups.Add(detail);
                }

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
                        Number = 1, Title = "Group Average Efficiency",
                        Formula = "Average(Shift A Eff, Shift B Eff, Shift C Eff)",
                        Substitution = "(" + string.Join(" + ", shiftDetails.Select(sd => sd.Efficiency)) + $") / {shiftDetails.Count}",
                        Result = groupAvgDetail.Efficiency.ToString("N2") + "%",
                        Description = "The overall group efficiency is the mathematical average of the calculated shift efficiencies."
                    });

                    result.Groups.Add(groupAvgDetail);
                }
            }
            
            // Shift Summaries & Plant Averages logic (cloned from testing-group-wise)
            var allShiftDetails = result.Groups.Where(g => g.Shift != "All").ToList();
            foreach (var s in new[] { "A", "B", "C" })
            {
                var sDetails = allShiftDetails.Where(d => d.Shift == s).ToList();
                if (!sDetails.Any()) continue;

                var sActualProd = sDetails.Sum(d => d.ActualProduction);
                var sCalcProd = sDetails.Sum(d => d.CalculatedProduction);
                var sEff = sDetails.Any() ? Math.Round(sDetails.Average(d => d.Efficiency), 2, MidpointRounding.AwayFromZero) : 0m;

                var shiftSummary = new TestingGroupDetailDto
                {
                    GroupName = "Plant Total",
                    Shift = s,
                    LoomNo = "Shift Summary",
                    SortNo = "All Types",
                    TotalLooms = sDetails.Sum(d => d.TotalLooms),
                    RunningLooms = sDetails.Sum(d => d.RunningLooms),
                    AvgRPM = sDetails.Any(d => d.RunningLooms > 0) ? Math.Round(sDetails.Where(d => d.RunningLooms > 0).Average(d => d.AvgRPM), 2) : 0,
                    ActualProduction = sActualProd,
                    CalculatedProduction = sCalcProd,
                    Efficiency = sEff
                };

                shiftSummary.Steps.Add(new CalculationStepDto { Number = 1, Title = $"Shift {s} Total Production", Formula = "Sum(Actual)", Substitution = "...", Result = sActualProd.ToString("N2") });
                shiftSummary.Steps.Add(new CalculationStepDto { Number = 2, Title = $"Shift {s} Capacity Sum", Formula = "Sum(Capacity)", Substitution = "...", Result = sCalcProd.ToString("N2") });
                shiftSummary.Steps.Add(new CalculationStepDto { Number = 3, Title = $"Shift {s} Avg Efficiency", Formula = "Average(Group Efficiencies)", Substitution = "...", Result = sEff.ToString("N2") + "%" });
                result.ShiftSummaries.Add(shiftSummary);
            }

            var groupAverages = result.Groups.Where(g => g.Shift == "All").ToList();
            if (groupAverages.Any())
            {
                var pActualProd = groupAverages.Sum(g => g.ActualProduction);
                var pCalcProd = groupAverages.Sum(g => g.CalculatedProduction);
                var pEff = pCalcProd > 0 ? Math.Round((pActualProd / pCalcProd) * 100, 2) : 0;
                
                var plantAvg = new TestingGroupDetailDto
                {
                    GroupName = "Plant Total", Shift = "All", LoomNo = "Plant Average",
                    ActualProduction = pActualProd, CalculatedProduction = pCalcProd, Efficiency = pEff,
                    AvgRPM = Math.Round(groupAverages.Average(g => g.AvgRPM), 2),
                    AvgPPI = Math.Round(groupAverages.Average(g => g.AvgPPI), 2)
                };
                plantAvg.Steps.Add(new CalculationStepDto { Number = 1, Title = "Plant Avg Efficiency", Formula = "Actual / Calc * 100", Result = pEff.ToString("N2") + "%" });
                result.PlantAverages.Add(plantAvg);
            }

            result.RawData.ProductionRecords = prodData;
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
