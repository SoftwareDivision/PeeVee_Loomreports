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
                    var runningLoomsList = shiftRecords.Where(x => (x.Prod.RPM ?? 0) > 0).ToList();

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
                            RunningLooms = (x.Prod.RPM ?? 0) > 0 ? 1 : 0,
                            AvgRPM = (decimal)(x.Prod.RPM ?? 0),
                            ActualProduction = Math.Round(x.Prod.ProductionMeters ?? 0, 2),
                            AvgEPI = (decimal)(x.Prod.EPI ?? 0),
                            AvgPPI = (decimal)(x.Prod.PPI ?? 0)
                        };

                        if (loomDetail.AvgPPI > 1.25m && loomDetail.RunningLooms > 0)
                        {
                            var calcProd = (60.0 * 8.0 * (double)loomDetail.AvgRPM * 1.0) / (39.37 * ((double)loomDetail.AvgPPI - 1.25));
                            loomDetail.CalculatedProduction = (decimal)Math.Round(calcProd, 2, MidpointRounding.AwayFromZero);
                            if (loomDetail.CalculatedProduction > 0)
                            {
                                loomDetail.Efficiency = Math.Round((loomDetail.ActualProduction / loomDetail.CalculatedProduction) * 100, 2, MidpointRounding.AwayFromZero);
                            }

                            loomDetail.Steps.Add(new CalculationStepDto
                            {
                                Number = 1, Title = "Loom Capacity (100%)",
                                Formula = "(60 * 8 * RPM * 1) / (39.37 * (PPI - 1.25))",
                                Substitution = $"(480 * {loomDetail.AvgRPM} * 1) / (39.37 * ({loomDetail.AvgPPI} - 1.25))",
                                Result = loomDetail.CalculatedProduction.ToString("N2") + " Mtrs",
                                Description = "Theoretical capacity for this specific loom and shift."
                            });

                            loomDetail.Steps.Add(new CalculationStepDto
                            {
                                Number = 2, Title = "Loom Efficiency",
                                Formula = "(Actual / Capacity) * 100",
                                Substitution = $"({loomDetail.ActualProduction} / {loomDetail.CalculatedProduction}) * 100",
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
                        Formula = "Count(RPM > 0)", 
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
                        // Explicit Shift Capacity formula: (60 * 8 * AvgRPM * RunningLoomCount) / (39.37 * (AvgPPI - 1.25))
                        var calcProd = (60.0 * 8.0 * (double)detail.AvgRPM * (double)detail.RunningLooms) / (39.37 * ((double)detail.AvgPPI - 1.25));
                        detail.CalculatedProduction = (decimal)Math.Round(calcProd, 2, MidpointRounding.AwayFromZero);

                        detail.Steps.Add(new CalculationStepDto
                        {
                            Number = 4, Title = "Theoretical Capacity (100%)",
                            Formula = "(60 * 8 * AvgRPM * RunningLoomCount) / (39.37 * (AvgPPI - 1.25))",
                            Substitution = $"(480 * {detail.AvgRPM} * {detail.RunningLooms}) / (39.37 * ({detail.AvgPPI} - 1.25))",
                            Result = detail.CalculatedProduction.ToString("N2") + " Meters",
                            Description = "Shift-wise capacity based purely on the averages calculated above."
                        });

                        if (detail.CalculatedProduction > 0)
                        {
                            detail.Efficiency = Math.Round((detail.ActualProduction / detail.CalculatedProduction) * 100, 2, MidpointRounding.AwayFromZero);
                            detail.Steps.Add(new CalculationStepDto
                            {
                                Number = 5, Title = "Shift Efficiency",
                                Formula = "(Actual Meters / Theoretical Capacity) * 100",
                                Substitution = $"({detail.ActualProduction} / {detail.CalculatedProduction}) * 100",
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

                var shiftSummary = new TestingGroupDetailDto
                {
                    GroupName = "Plant Total",
                    Shift = s,
                    LoomNo = "Shift Summary",
                    SortNo = "All Groups",
                    TotalLooms = sDetails.Sum(d => d.TotalLooms),
                    RunningLooms = sDetails.Sum(d => d.RunningLooms),
                    AvgRPM = sDetails.Any(d => d.RunningLooms > 0) ? Math.Round(sDetails.Where(d => d.RunningLooms > 0).Average(d => d.AvgRPM), 2) : 0,
                    ActualProduction = sDetails.Sum(d => d.ActualProduction),
                    CalculatedProduction = sDetails.Sum(d => d.CalculatedProduction),
                    Efficiency = sDetails.Sum(d => d.CalculatedProduction) > 0 
                        ? Math.Round((sDetails.Sum(d => d.ActualProduction) / sDetails.Sum(d => d.CalculatedProduction)) * 100, 2) 
                        : 0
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

                shiftSummary.Steps.Add(new CalculationStepDto
                {
                    Number = 3, Title = $"Shift {s} Aggregate Efficiency",
                    Formula = "(Total Actual / Total Capacity) * 100",
                    Substitution = $"({shiftSummary.ActualProduction} / {shiftSummary.CalculatedProduction}) * 100",
                    Result = shiftSummary.Efficiency.ToString("N2") + "%",
                    Description = $"Plant-wide performance for Shift {s}."
                });

                result.ShiftSummaries.Add(shiftSummary);
            }

            // --- NEW: Calculate Plant Averages Audit ---
            var groupAverages = result.Groups.Where(g => g.Shift == "All").ToList();
            if (groupAverages.Any())
            {
                var plantAvg = new TestingGroupDetailDto
                {
                    GroupName = "Plant Total",
                    Shift = "All",
                    LoomNo = "Plant Average",
                    ActualProduction = groupAverages.Sum(g => g.ActualProduction),
                    AvgRPM = Math.Round(groupAverages.Average(g => g.AvgRPM), 2),
                    AvgPPI = Math.Round(groupAverages.Average(g => g.AvgPPI), 2),
                    AvgEPI = Math.Round(groupAverages.Average(g => g.AvgEPI), 2),
                    CalculatedProduction = groupAverages.Sum(g => g.CalculatedProduction),
                    Efficiency = groupAverages.Sum(g => g.CalculatedProduction) > 0 
                        ? Math.Round((groupAverages.Sum(g => g.ActualProduction) / groupAverages.Sum(g => g.CalculatedProduction)) * 100, 2) 
                        : 0
                };

                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 1, Title = "Plant Avg RPM",
                    Formula = "Average(Group RPMs)",
                    Substitution = "(" + string.Join(" + ", groupAverages.Select(g => g.AvgRPM)) + $") / {groupAverages.Count}",
                    Result = plantAvg.AvgRPM.ToString("N2"),
                    Description = "Average speed of all running looms in the plant."
                });

                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 2, Title = "Plant Avg PPI",
                    Formula = "Average(Group PPIs)",
                    Substitution = "(" + string.Join(" + ", groupAverages.Select(g => g.AvgPPI)) + $") / {groupAverages.Count}",
                    Result = plantAvg.AvgPPI.ToString("N2"),
                    Description = "Average pick density across the entire plant."
                });

                // Total Pick Calculation: 39.37 * Production * PPI
                var totalPick = (double)plantAvg.ActualProduction * 39.37 * (double)plantAvg.AvgPPI;
                
                plantAvg.Steps.Add(new CalculationStepDto
                {
                    Number = 3, Title = "Plant Total Picks",
                    Formula = "Total Actual Meters * 39.37 * Plant Avg PPI",
                    Substitution = $"{plantAvg.ActualProduction} * 39.37 * {plantAvg.AvgPPI}",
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
