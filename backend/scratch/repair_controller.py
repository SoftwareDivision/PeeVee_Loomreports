import os

path = r'd:\KiranW\Projects\Peevee_Loomreports\peevee-report\backend\PeeVee.API\Controllers\ReportsController.cs'

with open(path, 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Keep lines 1-194 (0-indexed 0 to 193)
header = lines[:194]

# Lines from 705 onwards (0-indexed 704 to end)
footer = lines[705:]

clean_code = """        [HttpGet("group-wise")]
        [PeeVee.API.Attributes.PagePermission("Group Wise Report")]
        public async Task<ActionResult<GroupWiseReportDto>> GetGroupWiseReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift)
        {
            try
            {
                var targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
                var startOfMonth = new DateOnly(targetDate.Year, targetDate.Month, 1);
                
                var groups = await _context.LoomGroups.ToListAsync();
                var sorts = await _context.SortMaster.ToListAsync();
                var sortLookup = sorts.Where(s => !string.IsNullOrEmpty(s.SortNo))
                                    .GroupBy(s => s.SortNo)
                                    .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

                var todayProdData = await _productionRepo.ListAsync(new ProductionFilterSpecification(targetDate, null));
                var mtdProdData = await _productionRepo.ListAsync(new ProductionFilterSpecification(startOfMonth, targetDate, null));

                var result = new GroupWiseReportDto();

                var detentionReasonsDict = await _context.DetentionReasons
                    .Where(r => r.IsActive).ToDictionaryAsync(r => r.Id, r => r);

                var majDetTodayTop = await _context.MajorDetentionEntries.Where(d => d.Date == targetDate).ToListAsync();
                
                var additionalInfo = await _context.ReportAdditionalInfo
                    .Where(a => a.Date == targetDate).OrderByDescending(a => a.UpdatedAt).FirstOrDefaultAsync();

                if (additionalInfo != null)
                {
                    result.Remarks = additionalInfo.Remarks ?? "";
                    result.PlantUnitToday = additionalInfo.PlantUnitToday;
                }
                var mtdAddInfo = await _context.ReportAdditionalInfo.Where(a => a.Date >= startOfMonth && a.Date <= targetDate).ToListAsync();
                result.PlantUnitUpToDate = mtdAddInfo.Sum(a => a.PlantUnitToday);

                var formulaNames = new[] { "AveragePick", "AverageEPI", "CalculatedProduction", "Efficiency", "LossEfficiency", "TotalMajorDetention", "TotalEfficiency" };
                var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, targetDate);

                var calcProdFormula = formulaMap["CalculatedProduction"];
                var effFormula = formulaMap["Efficiency"];
                var lossEffFormula = formulaMap["LossEfficiency"];
                var totalEffFormula = formulaMap["TotalEfficiency"];

                decimal plantActualTodayTotal = 0;
                decimal plantActualMtdTotal = 0;
                decimal plantCalcTodayTotal = 0;
                decimal plantCalcMtdTotal = 0;

                foreach (var group in groups)
                {
                    var groupLoomNos = ParseLoomRanges(group.LoomRanges);
                    var groupToday = todayProdData.Where(p => int.TryParse(p.LoomNo, out int lNo) && groupLoomNos.Contains(lNo)).ToList();
                    var groupMtd = mtdProdData.Where(p => int.TryParse(p.LoomNo, out int lNo) && groupLoomNos.Contains(lNo)).ToList();
                    
                    async Task<(ShiftMetricsDto dto, double rawPick, double rawEpi, double rawRpm)> CalcMetricsInternalAsync(List<DailyProduction> dataset, List<MajorDetentionEntry> detentions, string shiftName)
                    {
                        var sData = dataset.Where(p => p.ShiftName == shiftName && (p.ProductionMeters ?? 0) > 0).ToList();
                        var actualProd = sData.Sum(p => p.ProductionMeters ?? 0);
                        var rawRPM = sData.Any() ? sData.Average(p => (double)(p.RPM ?? 0)) : 0.0;
                        var sPickSum = sData.Sum(p => p.PPI ?? 0);
                        var sEpiSum = sData.Sum(p => p.EPI ?? 0);
                        var sCount = sData.Count(p => (p.PPI ?? 0) > 0 || (p.EPI ?? 0) > 0);
                        var rawPick = sCount > 0 ? (double)sPickSum / sCount : 0.0;
                        var rawEpi = sCount > 0 ? (double)sEpiSum / sCount : 0.0;

                        var sCalc = 0.0;
                        if (calcProdFormula != null && rawRPM > 0 && rawPick > 1.25 && sData.Count > 0)
                            sCalc = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> { { "AvgRPM", rawRPM }, { "LoomCount", sData.Count }, { "AvgPPI", rawPick } });

                        var eff = 0m;
                        if (effFormula != null && sCalc > 0)
                            eff = (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> { { "Production", (double)actualProd }, { "CalculatedProduction", sCalc } });
                        
                        var sDet = detentions.Where(d => d.GroupId == group.GroupId && d.Shift == shiftName).ToList();
                        var sDetMins = sDet.Where(d => detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal).Sum(d => d.Minutes);

                        var lossEff = 0m;
                        if (lossEffFormula != null && sDetMins > 0)
                            lossEff = (decimal)_formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double> { { "Minutes", (double)sDetMins } });

                        var totalEff = (totalEffFormula != null) ? (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double> { { "Efficiency", (double)eff }, { "LossEfficiency", (double)lossEff } }) : eff + lossEff;
                        
                        return (new ShiftMetricsDto {
                            Production = actualProd, Efficiency = eff, 
                            LossEfficiency = (decimal)Math.Round((double)lossEff, 2, MidpointRounding.AwayFromZero),
                            TotalEfficiency = (decimal)Math.Round((double)totalEff, 2, MidpointRounding.AwayFromZero),
                            EPI = (decimal)Math.Round(rawEpi, 2, MidpointRounding.AwayFromZero),
                            Pick = (decimal)Math.Round(rawPick, 2, MidpointRounding.AwayFromZero),
                            RPM = (decimal)Math.Round(rawRPM, 2, MidpointRounding.AwayFromZero),
                            CalculatedProduction = (decimal)sCalc, RunningLooms = sData.Count
                        }, rawPick, rawEpi, rawRPM);
                    }

                    var groupMtdDet = await _context.MajorDetentionEntries.Where(d => d.GroupId == group.GroupId && d.Date >= startOfMonth && d.Date <= targetDate).ToListAsync();
                    var resA = await CalcMetricsInternalAsync(groupToday, majDetTodayTop, "A");
                    var resB = await CalcMetricsInternalAsync(groupToday, majDetTodayTop, "B");
                    var resC = await CalcMetricsInternalAsync(groupToday, majDetTodayTop, "C");
                    var mtdA = await CalcMetricsInternalAsync(groupMtd, groupMtdDet, "A");
                    var mtdB = await CalcMetricsInternalAsync(groupMtd, groupMtdDet, "B");
                    var mtdC = await CalcMetricsInternalAsync(groupMtd, groupMtdDet, "C");

                    var runToday = new[] { resA, resB, resC }.Where(s => s.dto.Production > 0 || (s.dto.RPM > 0 && s.dto.CalculatedProduction > 0)).ToList();
                    var runMtd = new[] { mtdA, mtdB, mtdC }.Where(s => s.dto.Production > 0 || (s.dto.RPM > 0 && s.dto.CalculatedProduction > 0)).ToList();

                    var todayEffGroup = runToday.Any() ? Math.Round(runToday.Average(s => s.dto.TotalEfficiency), 2) : 0m;
                    var mtdEffGroup = runMtd.Any() ? Math.Round(runMtd.Average(s => s.dto.TotalEfficiency), 2) : 0m;

                    var gActualT = resA.dto.Production + resB.dto.Production + resC.dto.Production;
                    var gActualM = mtdA.dto.Production + mtdB.dto.Production + mtdC.dto.Production;

                    decimal GetAvg(List<DailyProduction> list, Func<DailyProduction, decimal?> sel) {
                        var filtered = list.Where(p => (sel(p) ?? 0) > 0).ToList();
                        return (decimal)(filtered.Any() ? Math.Round(filtered.Average(p => (double)sel(p)!.Value), 2) : 0.0);
                    }

                    var tRun = groupToday.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                    var mRun = groupMtd.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();

                    result.Groups.Add(new GroupProductionDto {
                        GroupId = group.GroupId, GroupName = group.GroupName, LoomRanges = group.LoomRanges,
                        ShiftA = resA.dto, ShiftB = resB.dto, ShiftC = resC.dto,
                        TotalMeters = new MetricPairDto { Today = gActualT, UpToDate = gActualM },
                        AverageEfficiency = new MetricPairDto { Today = todayEffGroup, UpToDate = mtdEffGroup },
                        AvgEPI = new MetricPairDto { Today = GetAvg(tRun, p => p.EPI), UpToDate = GetAvg(mRun, p => p.EPI) },
                        AvgPick = new MetricPairDto { Today = GetAvg(tRun, p => p.PPI), UpToDate = GetAvg(mRun, p => p.PPI) },
                        AvgRPM = new MetricPairDto { Today = GetAvg(tRun, p => p.RPM), UpToDate = GetAvg(mRun, p => p.RPM) }
                    });

                    plantActualTodayTotal += gActualT;
                    plantActualMtdTotal += gActualM;
                    plantCalcTodayTotal += resA.dto.CalculatedProduction + resB.dto.CalculatedProduction + resC.dto.CalculatedProduction;
                    plantCalcMtdTotal += mtdA.dto.CalculatedProduction + mtdB.dto.CalculatedProduction + mtdC.dto.CalculatedProduction;
                }

                foreach (var s in new[] { "A", "B", "C" })
                {
                    var sToday = todayProdData.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();
                    var sMtd   = mtdProdData.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();
                    var actualT = sToday.Sum(p => p.ProductionMeters ?? 0);
                    var actualM = sMtd.Sum(p => p.ProductionMeters ?? 0);

                    var weightedSum = result.Groups.Sum(g => { var m = (s == "A") ? g.ShiftA : (s == "B") ? g.ShiftB : g.ShiftC; return m.RunningLooms * m.Efficiency; });
                    var runningLooms = result.Groups.Sum(g => { var m = (s == "A") ? g.ShiftA : (s == "B") ? g.ShiftB : g.ShiftC; return m.RunningLooms; });
                    var effT = runningLooms > 0 ? Math.Round(weightedSum / runningLooms, 2) : 0m;

                    var rpmM = sMtd.Any() ? sMtd.Average(p => (double)(p.RPM ?? 0)) : 0.0;
                    var pickM = sMtd.Any(p => (p.PPI ?? 0) > 0) ? sMtd.Where(p => (p.PPI ?? 0) > 0).Average(p => (double)(p.PPI ?? 0)) : 0.0;
                    var calcM = (calcProdFormula != null && rpmM > 0 && pickM > 1.25 && sMtd.Count > 0) ? _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> { { "AvgRPM", rpmM }, { "LoomCount", sMtd.Count }, { "AvgPPI", pickM } }) : 0.0;
                    var effM = (effFormula != null && calcM > 0) ? Math.Round((decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> { { "Production", (double)actualM }, { "CalculatedProduction", calcM } }), 2) : (calcM > 0 ? Math.Round((decimal)(((double)actualM / calcM) * 100), 2) : 0m);

                    result.ShiftSummary.Add(new ShiftSummaryDto { Shift = s, Production = new MetricPairDto { Today = actualT, UpToDate = actualM }, Efficiency = new MetricPairDto { Today = effT, UpToDate = effM } });
                }

                decimal GetPavg(List<DailyProduction> list, Func<DailyProduction, decimal?> sel) => list.Any(p => (sel(p) ?? 0) > 0) ? (decimal)Math.Round(list.Where(p => (sel(p) ?? 0) > 0).Average(p => (double)sel(p)!.Value), 2) : 0m;
                var runT = todayProdData.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                var runM = mtdProdData.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                var avgPickT = GetPavg(runT, p => p.PPI);
                var avgPickM = GetPavg(runM, p => p.PPI);

                var tPickT = (decimal)await _formulaService.EvaluateAsync("TotalPick", targetDate, new Dictionary<string, double> { { "Production", (double)plantActualTodayTotal }, { "AvgPick", (double)avgPickT } });
                var tPickM = (decimal)await _formulaService.EvaluateAsync("TotalPick", targetDate, new Dictionary<string, double> { { "Production", (double)plantActualMtdTotal }, { "AvgPick", (double)avgPickM } });

                result.PlantAvg = new PlantAvgDto {
                    AverageEfficiency = new MetricPairDto { Today = result.ShiftSummary.Any() ? Math.Round(result.ShiftSummary.Average(s => s.Efficiency.Today), 2) : 0m, UpToDate = result.ShiftSummary.Any() ? Math.Round(result.ShiftSummary.Average(s => s.Efficiency.UpToDate), 2) : 0m },
                    TotalMeters = new MetricPairDto { Today = plantActualTodayTotal, UpToDate = plantActualMtdTotal },
                    AvgPick = new MetricPairDto { Today = avgPickT, UpToDate = avgPickM },
                    AvgEPI = new MetricPairDto { Today = GetPavg(runT, p => p.EPI), UpToDate = GetPavg(runM, p => p.EPI) },
                    AvgRPM = new MetricPairDto { Today = GetPavg(runT, p => p.RPM), UpToDate = GetPavg(runM, p => p.RPM) },
                    TotalPick = new MetricPairDto { Today = (decimal)Math.Round((double)tPickT, 2), UpToDate = (decimal)Math.Round((double)tPickM, 2) }
                };

                var detentionFormula = await _formulaService.GetEffectiveFormulaAsync("MajorDetentionCalculation", targetDate);
                var majDetMtd = await _context.MajorDetentionEntries.Where(d => d.Date >= startOfMonth && d.Date <= targetDate).ToListAsync();
                var distinctReasons = await _context.DetentionReasons.Where(r => r.IsActive).OrderBy(r => r.Sequence).ToListAsync();
                var allDbGroups = await _context.LoomGroups.ToListAsync();
                
                int totalLooms = 0;
                foreach(var g in allDbGroups) totalLooms += ParseLoomRanges(g.LoomRanges).Count;
                if (totalLooms == 0) totalLooms = await _context.LoomMaster.CountAsync();

                var reasonToday = distinctReasons.ToDictionary(r => r.Id, r => 0m);
                var reasonMtd = distinctReasons.ToDictionary(r => r.Id, r => 0m);

                foreach (var g in allDbGroups) {
                    var gTodayMins = majDetTodayTop.Where(d => d.GroupId == g.GroupId && detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal).Sum(d => d.Minutes);
                    var gMtdMins = majDetMtd.Where(d => d.GroupId == g.GroupId && detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal).Sum(d => d.Minutes);
                    var gRanges = ParseLoomRanges(g.LoomRanges).Count;
                    
                    decimal calcPts(decimal mins) => (detentionFormula != null && totalLooms > 0 && mins > 0) ? (decimal)_formulaService.Evaluate(detentionFormula.Expression, new Dictionary<string, double> { { "SumOfMinutes", (double)mins }, { "NumberOfLoomsInGroup", (double)gRanges }, { "TotalNumberOfLooms", (double)totalLooms } }) : mins;
                    
                    var ptsT = calcPts((decimal)gTodayMins);
                    var ptsM = calcPts((decimal)gMtdMins);

                    foreach(var r in distinctReasons) {
                        var rMinsT = (decimal)majDetTodayTop.Where(d => d.GroupId == g.GroupId && d.DetentionReasonId == r.Id).Sum(d => d.Minutes);
                        var rMinsM = (decimal)majDetMtd.Where(d => d.GroupId == g.GroupId && d.DetentionReasonId == r.Id).Sum(d => d.Minutes);
                        if (!r.ExcludeFromTotal) {
                            if (gTodayMins > 0) reasonToday[r.Id] += ptsT * (rMinsT / (decimal)gTodayMins);
                            if (gMtdMins > 0) reasonMtd[r.Id] += ptsM * (rMinsM / (decimal)gMtdMins);
                        } else {
                            reasonToday[r.Id] += rMinsT;
                            reasonMtd[r.Id] += rMinsM;
                        }
                    }
                }

                foreach (var r in distinctReasons) result.MajorDetentions.Add(new DetentionSummaryMetricDto { Reason = r.ReasonName, Today = Math.Round(reasonToday[r.Id], 0).ToString(), UpToDate = Math.Round(reasonMtd[r.Id], 0).ToString(), ExcludeFromTotal = r.ExcludeFromTotal });

                return Ok(result);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }

        [HttpPost("additional-info")]
        [PeeVee.API.Attributes.PagePermission("Group Wise Report")]
        public async Task<IActionResult> SaveAdditionalInfo([FromBody] ReportAdditionalInfo input)
        {
            try
            {
                var existing = await _context.ReportAdditionalInfo.FirstOrDefaultAsync(a => a.Date == input.Date);
                if (existing != null)
                {
                    existing.Remarks = input.Remarks;
                    existing.PlantUnitToday = input.PlantUnitToday;
                    existing.PlantUnitUpToDate = input.PlantUnitUpToDate;
                    existing.UpdatedAt = DateTime.UtcNow;
                    _context.ReportAdditionalInfo.Update(existing);
                }
                else
                {
                    var newInfo = new ReportAdditionalInfo { Date = input.Date, Remarks = input.Remarks, PlantUnitToday = input.PlantUnitToday, PlantUnitUpToDate = input.PlantUnitUpToDate, UpdatedAt = DateTime.UtcNow };
                    await _context.ReportAdditionalInfo.AddAsync(newInfo);
                }
                await _context.SaveChangesAsync();
                return Ok(new { Message = "Success" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { Message = ex.Message, Detail = ex.InnerException?.Message });
            }
        }
"""

with open(path, 'w', encoding='utf-8') as f:
    f.writelines(header)
    f.write(clean_code)
    f.writelines(footer)
