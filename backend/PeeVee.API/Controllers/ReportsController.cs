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
    [ApiController]
    [Route("api/[controller]")]
    [Microsoft.AspNetCore.Authorization.Authorize]
    public partial class ReportsController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IRepository<DailyProduction> _productionRepo;
        private readonly IRepository<DetentionData> _detentionRepo;
        private readonly IRepository<KnottingGaittingData> _knottingRepo;
        private readonly IRepository<MachineProductionData> _machineRepo;
        private readonly Services.IFormulaService _formulaService;
        private readonly Services.IAuditService _audit;

        public ReportsController(
            AppDbContext context,
            IRepository<DailyProduction> productionRepo,
            IRepository<DetentionData> detentionRepo,
            IRepository<KnottingGaittingData> knottingRepo,
            IRepository<MachineProductionData> machineRepo,
            Services.IFormulaService formulaService,
            Services.IAuditService audit)
        {
            _context = context;
            _productionRepo = productionRepo;
            _detentionRepo = detentionRepo;
            _knottingRepo = knottingRepo;
            _machineRepo = machineRepo;
            _formulaService = formulaService;
            _audit = audit;
        }

        private async Task<decimal> EvaluateAverageAsync<T>(string formulaName, DateOnly date, IEnumerable<T> items, Func<T, Dictionary<string, double>> paramSelector, string? scope = null)
        {
            if (items == null || !items.Any()) return 0m;

            var formula = await _formulaService.GetEffectiveFormulaAsync(formulaName, date, scope);
            if (formula == null) return 0m;

            double sum = 0;
            int count = 0;

            foreach (var item in items)
            {
                var parameters = paramSelector(item);
                sum += _formulaService.Evaluate(formula.Expression, parameters);
                count++;
            }

            return count > 0 ? (decimal)(sum / count) : 0m;
        }

        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  Debug Endpoint (Remove in Production)
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        [HttpGet("debug/permissions")]
        public async Task<IActionResult> GetMyPermissions()
        {
            var userIdStr = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            if (string.IsNullOrEmpty(userIdStr)) return Unauthorized("No User ID claim found");
            
            var userId = int.Parse(userIdStr);
            var user = await _context.Users.Include(u => u.Role).FirstOrDefaultAsync(u => u.Id == userId);
            
            if (user == null) return Unauthorized("User not found in DB");
            
            var permissions = await _context.RolePermissions
                .Include(rp => rp.AppPage)
                .Where(rp => rp.RoleId == user.RoleId)
                .Select(rp => new 
                {
                    Page = rp.AppPage.Name,
                    Route = rp.AppPage.Route,
                    rp.CanView,
                    rp.CanEdit,
                    rp.CanDelete
                })
                .ToListAsync();
                
            return Ok(new 
            {
                User = user.Name,
                Role = user.Role?.Name,
                Permissions = permissions
            });
        }

        [HttpGet("debug/sys-permissions")]
        [Microsoft.AspNetCore.Authorization.AllowAnonymous]
        public async Task<IActionResult> GetSystemPermissions()
        {
            var pages = await _context.AppPages.ToListAsync();
            var roles = await _context.Roles.ToListAsync();
            var permissions = await _context.RolePermissions
                .Include(rp => rp.Role)
                .Include(rp => rp.AppPage)
                .ToListAsync();

            return Ok(new 
            {
                TotalPages = pages.Count,
                PageNames = pages.Select(p => p.Name).ToList(),
                Roles = roles.Select(r => r.Name).ToList(),
                AdminPermissions = permissions
                    .Where(p => p.Role.Name == "Administrator")
                    .Select(p => new { Page = p.AppPage.Name, p.CanView, p.CanEdit })
                    .ToList()
            });
        }

        [HttpGet("debug/users")]
        [Microsoft.AspNetCore.Authorization.AllowAnonymous]
        public async Task<IActionResult> GetSystemUsers()
        {
            var users = await _context.Users.Include(u => u.Role).ToListAsync();
            var roles = await _context.Roles.ToListAsync();
            
            return Ok(new 
            { 
                Users = users.Select(u => new { u.Id, u.Name, u.Email, RoleId = u.RoleId, RoleName = u.Role?.Name }),
                Roles = roles.Select(r => new { r.Id, r.Name })
            });
        }

        [HttpGet("debug/data-counts")]
        [Microsoft.AspNetCore.Authorization.AllowAnonymous]
        public async Task<IActionResult> GetDataCounts()
        {
            return Ok(new 
            {
                DailyProduction = await _context.DailyProduction.CountAsync(),
                LoomMaster = await _context.LoomMaster.CountAsync(),
                SortMaster = await _context.SortMaster.CountAsync(),
                KnottingGaitting = await _context.KnottingGaittingData.CountAsync(),
                MachineProduction = await _context.MachineProductionData.CountAsync(),
                Detentions = await _context.DetentionData.CountAsync()
            });
        }

        [HttpGet("debug/max-date")]
        [Microsoft.AspNetCore.Authorization.AllowAnonymous]
        public async Task<IActionResult> GetMaxDate()
        {
            var maxDate = await _context.DailyProduction.MaxAsync(p => (DateOnly?)p.ProductionDate);
            return Ok(new { MaxProductionDate = maxDate });
        }

        [HttpPost("sync-postgres")]
        [Microsoft.AspNetCore.Authorization.AllowAnonymous]
        public async Task<IActionResult> SyncPostgres([FromServices] Services.IPostgresLiveSyncService syncService)
        {
            var count = await syncService.SyncLatestAsync();
            return Ok(new { message = $"Synchronized {count} records from PostgreSQL.", newRecords = count });
        }

        [HttpPost("debug/seed-today")]
        [Microsoft.AspNetCore.Authorization.AllowAnonymous]
        public async Task<IActionResult> SeedTodayData()
        {
            var today = DateOnly.FromDateTime(DateTime.UtcNow);
            if (await _context.DailyProduction.AnyAsync(p => p.ProductionDate >= today))
            {
                return Ok("Data for today already exists.");
            }

            var lastDateWithData = await _context.DailyProduction
                .OrderByDescending(p => p.ProductionDate)
                .Select(p => p.ProductionDate)
                .FirstOrDefaultAsync();

            if (lastDateWithData == default) return BadRequest("No historical data to copy from.");

            var sourceData = await _context.DailyProduction
                .Where(p => p.ProductionDate == lastDateWithData)
                .AsNoTracking()
                .ToListAsync();

            var newData = sourceData.Select(p => {
                p.ProductionId = 0; // Reset ID for new insertion
                p.ProductionDate = today;
                return p;
            }).ToList();

            await _context.DailyProduction.AddRangeAsync(newData);
            await _context.SaveChangesAsync();

            return Ok($"Seeded {newData.Count} records for {today:yyyy-MM-dd} from {lastDateWithData:yyyy-MM-dd}.");
        }

        [HttpGet("group-wise")]
        [PeeVee.API.Attributes.PagePermission("Group Wise Report")]
        public async Task<ActionResult<GroupWiseReportDto>> GetGroupWiseReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate,
            [FromQuery] string? groupIds)
        {
            try
            {
                var targetDate = endDate ?? date ?? DateOnly.FromDateTime(DateTime.UtcNow);
                var startOfMonth = startDate ?? new DateOnly(targetDate.Year, targetDate.Month, 1);
                var last7DaysStart = targetDate.AddDays(-6);
                var queryStart = startOfMonth < last7DaysStart ? startOfMonth : last7DaysStart;
                
                var groupIdsList = !string.IsNullOrEmpty(groupIds) ? groupIds.Split(',').Select(int.Parse).ToList() : null;
                var groupsQuery = _context.LoomGroups.AsQueryable();
                if (groupIdsList != null) groupsQuery = groupsQuery.Where(g => groupIdsList.Contains(g.GroupId));
                var groups = await groupsQuery.ToListAsync();

                var groupLoomNosMap = groups.ToDictionary(g => g.GroupId, g => ParseLoomRanges(g.LoomRanges));
                var allFilteredLoomNos = groupLoomNosMap.Values.SelectMany(v => v).ToHashSet();

                var sorts = await _context.SortMaster.ToListAsync();
                var sortLookup = sorts.Where(s => !string.IsNullOrEmpty(s.SortNo))
                                    .GroupBy(s => s.SortNo)
                                    .ToDictionary(g => g.Key!, g => g.First(), StringComparer.OrdinalIgnoreCase);

                var todayProdData = await _productionRepo.ListAsync(new ProductionFilterSpecification(targetDate, null));
                var mtdProdData = await _productionRepo.ListAsync(new ProductionFilterSpecification(queryStart, targetDate, null));

                // Filter everything by the selected groups' looms
                todayProdData = todayProdData.Where(p => int.TryParse(p.LoomNo, out int lNo) && allFilteredLoomNos.Contains(lNo)).ToList();
                mtdProdData = mtdProdData.Where(p => int.TryParse(p.LoomNo, out int lNo) && allFilteredLoomNos.Contains(lNo)).ToList();
                var actualMtdProdData = mtdProdData.Where(p => p.ProductionDate >= startOfMonth).ToList();

                var result = new GroupWiseReportDto();

                var detentionReasonsDict = await _context.DetentionReasons
                    .Where(r => r.IsActive).ToDictionaryAsync(r => r.Id, r => r);

                var majDetTodayTop = await _context.MajorDetentionEntries.Where(d => d.Date == targetDate).ToListAsync();
                // Pre-fetch all MTD detentions once – reused by daily efficiency accumulation loop below
                var majDetMtdAll = await _context.MajorDetentionEntries
                    .Where(d => d.Date >= startOfMonth && d.Date <= targetDate)
                    .ToListAsync();
                
                if (groupIdsList != null)
                {
                    majDetTodayTop = majDetTodayTop.Where(d => d.GroupId.HasValue && groupIdsList.Contains(d.GroupId.Value)).ToList();
                    majDetMtdAll = majDetMtdAll.Where(d => d.GroupId.HasValue && groupIdsList.Contains(d.GroupId.Value)).ToList();
                }
                
                var additionalInfo = await _context.ReportAdditionalInfo
                    .Where(a => a.Date == targetDate).OrderByDescending(a => a.UpdatedAt).FirstOrDefaultAsync();

                if (additionalInfo != null)
                {
                    result.Remarks = additionalInfo.Remarks ?? "";
                    result.PlantUnitToday = additionalInfo.PlantUnitToday;
                }
                var mtdAddInfo = await _context.ReportAdditionalInfo.Where(a => a.Date >= startOfMonth && a.Date <= targetDate).ToListAsync();
                result.PlantUnitUpToDate = mtdAddInfo.Sum(a => a.PlantUnitToday);

                var isoMaster = await _context.IsoNumberMasters.FirstOrDefaultAsync();
                if (isoMaster != null)
                {
                    result.IsoNumber = isoMaster.IsoNumber;
                }

                var formulaNames = new[] { "AveragePick", "AverageEPI", "CalculatedProduction", "Efficiency", "LossEfficiency", "TotalMajorDetention", "TotalEfficiency", "TotalPick" };
                var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, targetDate);

                var calcProdFormula = formulaMap["CalculatedProduction"];
                var effFormula = formulaMap["Efficiency"];
                var lossEffFormula = formulaMap["LossEfficiency"];
                var totalEffFormula = formulaMap["TotalEfficiency"];

                decimal plantActualTodayTotal = 0;
                decimal plantActualMtdTotal = 0;
                decimal plantCalcTodayTotal = 0;
                decimal plantCalcMtdTotal = 0;

                var sWeightedSumMtd = new Dictionary<string, decimal> { { "A", 0m }, { "B", 0m }, { "C", 0m } };
                var sRunningLoomsSumMtd = new Dictionary<string, int> { { "A", 0 }, { "B", 0 }, { "C", 0 } };

                // ── MTD Shift Efficiency: Daily Accumulation ────────────────────────────────
                // The bulk approach (averaging all month's RPM/PPI then dividing) causes distortion
                // because the CalculatedProduction formula is non-linear in PPI: 1/(PPI-1.25).
                // We compute per-day, per-group metrics and aggregate, matching the TotalPick MTD method.
                var mtdDates = actualMtdProdData.Select(p => p.ProductionDate).Distinct().OrderBy(d => d).ToList();

                // Track weighted efficiency per (Group, Shift) for accurate MTD
                var groupShiftWeightedSumMtd = new Dictionary<(int GroupId, string ShiftName), decimal>();
                var groupShiftRunningLoomsSumMtd = new Dictionary<(int GroupId, string ShiftName), int>();

                foreach (var dayDate in mtdDates)
                {
                    var dayDet = majDetMtdAll.Where(d => d.Date == dayDate).ToList();
                    foreach (var shiftKey in new[] { "A", "B", "C" })
                    {
                        foreach (var grp in groups)
                        {
                            var gNos = groupLoomNosMap[grp.GroupId];
                            var sData = actualMtdProdData.Where(p =>
                                p.ProductionDate == dayDate && p.ShiftName == shiftKey &&
                                (p.ProductionMeters ?? 0) > 0 &&
                                int.TryParse(p.LoomNo, out int lNoDay) && gNos.Contains(lNoDay)
                            ).ToList();
                            if (!sData.Any()) continue;

                            var actual = sData.Sum(p => p.ProductionMeters ?? 0);
                            var rawRPM = sData.Average(p => (double)(p.RPM ?? 0));
                            var sPickSum = sData.Sum(p => p.PPI ?? 0);
                            var sPickCnt = sData.Count(p => (p.PPI ?? 0) > 0 || (p.EPI ?? 0) > 0);
                            var rawPick = sPickCnt > 0 ? (double)sPickSum / sPickCnt : 0.0;

                            double dayCalcProd = 0;
                            if (calcProdFormula != null && rawRPM > 0 && rawPick > 1.25 && sData.Count > 0)
                                dayCalcProd = _formulaService.Evaluate(calcProdFormula.Expression,
                                    new Dictionary<string, double> { { "AvgRPM", rawRPM }, { "LoomCount", sData.Count }, { "AvgPPI", rawPick } });

                            var dayEff = (effFormula != null && dayCalcProd > 0)
                                ? (decimal)_formulaService.Evaluate(effFormula.Expression,
                                    new Dictionary<string, double> { { "Production", (double)actual }, { "CalculatedProduction", dayCalcProd } })
                                : 0m;

                            var sDetMins = dayDet.Where(d => d.GroupId == grp.GroupId && d.Shift == shiftKey
                                && detentionReasonsDict.ContainsKey(d.DetentionReasonId)
                                && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal).Sum(d => d.Minutes);

                            var lossEff = (lossEffFormula != null && sDetMins > 0)
                                ? (decimal)_formulaService.Evaluate(lossEffFormula.Expression,
                                    new Dictionary<string, double> { { "Minutes", (double)sDetMins } })
                                : 0m;

                            var totalEff = totalEffFormula != null
                                ? (decimal)_formulaService.Evaluate(totalEffFormula.Expression,
                                    new Dictionary<string, double> { { "Efficiency", (double)dayEff }, { "LossEfficiency", (double)lossEff } })
                                : dayEff + lossEff;

                            sWeightedSumMtd[shiftKey] += sData.Count * totalEff;
                            sRunningLoomsSumMtd[shiftKey] += sData.Count;
                            
                            var gKey = (grp.GroupId, shiftKey);
                            groupShiftWeightedSumMtd[gKey] = groupShiftWeightedSumMtd.GetValueOrDefault(gKey) + sData.Count * totalEff;
                            groupShiftRunningLoomsSumMtd[gKey] = groupShiftRunningLoomsSumMtd.GetValueOrDefault(gKey) + sData.Count;
                        }
                    }
                }
                // ───────────────────────────────────────────────────────────────────────────


                foreach (var group in groups)
                {
                    var groupLoomNos = ParseLoomRanges(group.LoomRanges);
                    var groupToday = todayProdData.Where(p => int.TryParse(p.LoomNo, out int lNo) && groupLoomNos.Contains(lNo)).ToList();
                    var groupMtd = actualMtdProdData.Where(p => int.TryParse(p.LoomNo, out int lNo) && groupLoomNos.Contains(lNo)).ToList();
                    
                    (ShiftMetricsDto dto, double rawPick, double rawEpi, double rawRpm) CalcMetricsInternalAsync(List<DailyProduction> dataset, List<MajorDetentionEntry> detentions, string shiftName)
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
                    var resA = CalcMetricsInternalAsync(groupToday, majDetTodayTop, "A");
                    var resB = CalcMetricsInternalAsync(groupToday, majDetTodayTop, "B");
                    var resC = CalcMetricsInternalAsync(groupToday, majDetTodayTop, "C");
                    var mtdA = CalcMetricsInternalAsync(groupMtd, groupMtdDet, "A");
                    var mtdB = CalcMetricsInternalAsync(groupMtd, groupMtdDet, "B");
                    var mtdC = CalcMetricsInternalAsync(groupMtd, groupMtdDet, "C");

                    // Override bulk MTD efficiency with accumulated value from the pre-computed loop above
                    void OverrideWithAccumulated(ShiftMetricsDto dto, string shift) {
                        var k = (group.GroupId, shift);
                        if (groupShiftRunningLoomsSumMtd.TryGetValue(k, out int lms) && lms > 0) {
                            dto.TotalEfficiency = Math.Round(groupShiftWeightedSumMtd[k] / lms, 2);
                        }
                    }
                    OverrideWithAccumulated(mtdA.dto, "A");
                    OverrideWithAccumulated(mtdB.dto, "B");
                    OverrideWithAccumulated(mtdC.dto, "C");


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

                    var groupShiftSummary = new List<ShiftSummaryDto>
                    {
                        new ShiftSummaryDto
                        {
                            Shift = "A",
                            Production = new MetricPairDto { Today = resA.dto.Production, UpToDate = mtdA.dto.Production },
                            Efficiency = new MetricPairDto { Today = resA.dto.TotalEfficiency, UpToDate = mtdA.dto.TotalEfficiency }
                        },
                        new ShiftSummaryDto
                        {
                            Shift = "B",
                            Production = new MetricPairDto { Today = resB.dto.Production, UpToDate = mtdB.dto.Production },
                            Efficiency = new MetricPairDto { Today = resB.dto.TotalEfficiency, UpToDate = mtdB.dto.TotalEfficiency }
                        },
                        new ShiftSummaryDto
                        {
                            Shift = "C",
                            Production = new MetricPairDto { Today = resC.dto.Production, UpToDate = mtdC.dto.Production },
                            Efficiency = new MetricPairDto { Today = resC.dto.TotalEfficiency, UpToDate = mtdC.dto.TotalEfficiency }
                        }
                    };

                    result.Groups.Add(new GroupProductionDto {
                        GroupId = group.GroupId, GroupName = group.GroupName, LoomRanges = group.LoomRanges,
                        ShiftA = resA.dto, ShiftB = resB.dto, ShiftC = resC.dto,
                        ShiftSummary = groupShiftSummary,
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
                    // NOTE: sWeightedSumMtd is now populated via per-day loop below (daily accumulation)
                }



                // Pre-identify all loom numbers that belong to any group for consistent MTD calculations
                var allGroupLoomNos = allFilteredLoomNos;

                foreach (var s in new[] { "A", "B", "C" })
                {
                    var sToday = todayProdData.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();
                    var sMtd   = actualMtdProdData.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();
                    var actualT = sToday.Sum(p => p.ProductionMeters ?? 0);
                    var actualM = sMtd.Sum(p => p.ProductionMeters ?? 0);

                    var weightedSumT = result.Groups.Sum(g => { var m = (s == "A") ? g.ShiftA : (s == "B") ? g.ShiftB : g.ShiftC; return m.RunningLooms * m.TotalEfficiency; });
                    var runningLoomsT = result.Groups.Sum(g => { var m = (s == "A") ? g.ShiftA : (s == "B") ? g.ShiftB : g.ShiftC; return m.RunningLooms; });
                    var effT = runningLoomsT > 0 ? Math.Round(weightedSumT / runningLoomsT, 2) : 0m;

                    var effM = sRunningLoomsSumMtd[s] > 0 ? Math.Round(sWeightedSumMtd[s] / sRunningLoomsSumMtd[s], 2) : 0m;

                    result.ShiftSummary.Add(new ShiftSummaryDto { Shift = s, Production = new MetricPairDto { Today = actualT, UpToDate = actualM }, Efficiency = new MetricPairDto { Today = effT, UpToDate = effM } });
                }

                decimal GetPavg(List<DailyProduction> list, Func<DailyProduction, decimal?> sel) => list.Any(p => (sel(p) ?? 0) > 0) ? (decimal)Math.Round(list.Where(p => (sel(p) ?? 0) > 0).Average(p => (double)sel(p)!.Value), 2) : 0m;
                var runT = todayProdData.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                var runM = actualMtdProdData.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                var avgPickT = GetPavg(runT, p => p.PPI);
                var avgPickM = GetPavg(runM, p => p.PPI);

                var totalPickFormula = formulaMap.ContainsKey("TotalPick") ? formulaMap["TotalPick"] : null;
                decimal tPickT = 0;
                if (totalPickFormula != null)
                {
                    tPickT = (decimal)_formulaService.Evaluate(totalPickFormula.Expression, new Dictionary<string, double> { { "Production", (double)plantActualTodayTotal }, { "AvgPick", (double)avgPickT } });
                }

                decimal tPickSumMtd = 0;
                // mtdDates already computed above (in daily accumulation section)
                foreach (var d in mtdDates)
                {
                    decimal dayTotalPick = 0;
                    if (d == targetDate)
                    {
                        dayTotalPick = tPickT;
                    }
                    else
                    {
                        var dayData = actualMtdProdData.Where(p => p.ProductionDate == d && int.TryParse(p.LoomNo, out int lNo) && allGroupLoomNos.Contains(lNo)).ToList();
                        var dayProd = dayData.Sum(p => p.ProductionMeters ?? 0);
                        var dayRun = dayData.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                        var dayAvgPick = dayRun.Any(p => (p.PPI ?? 0) > 0) ? (decimal)Math.Round(dayRun.Where(p => (p.PPI ?? 0) > 0).Average(p => (double)p.PPI!.Value), 2, MidpointRounding.AwayFromZero) : 0m;
                        
                        if (totalPickFormula != null)
                        {
                            dayTotalPick = (decimal)_formulaService.Evaluate(totalPickFormula.Expression, new Dictionary<string, double> { { "Production", (double)dayProd }, { "AvgPick", (double)dayAvgPick } });
                        }
                    }
                    tPickSumMtd += dayTotalPick;
                }
                var tPickM = tPickSumMtd;

                result.PlantAvg = new PlantAvgDto {
                    AverageEfficiency = new MetricPairDto { Today = result.ShiftSummary.Any() ? Math.Round(result.ShiftSummary.Average(s => s.Efficiency.Today), 2) : 0m, UpToDate = result.ShiftSummary.Any() ? Math.Round(result.ShiftSummary.Average(s => s.Efficiency.UpToDate), 2) : 0m },
                    TotalMeters = new MetricPairDto { Today = plantActualTodayTotal, UpToDate = plantActualMtdTotal },
                    AvgPick = new MetricPairDto { Today = avgPickT, UpToDate = avgPickM },
                    AvgEPI = new MetricPairDto { Today = GetPavg(runT, p => p.EPI), UpToDate = GetPavg(runM, p => p.EPI) },
                    AvgRPM = new MetricPairDto { Today = GetPavg(runT, p => p.RPM), UpToDate = GetPavg(runM, p => p.RPM) },
                    TotalPick = new MetricPairDto { Today = (decimal)Math.Round((double)tPickT, 2), UpToDate = (decimal)Math.Round((double)tPickM, 2) }
                };

                // ── 7-Day Comparison (Daily Trend) ──────────────────────────────────────────
                var last7Days = Enumerable.Range(0, 7).Select(i => targetDate.AddDays(-i)).OrderBy(d => d).ToList();
                foreach (var day in last7Days)
                {
                    var dayData = mtdProdData.Where(p => p.ProductionDate == day && int.TryParse(p.LoomNo, out int lNo) && allGroupLoomNos.Contains(lNo)).ToList();
                    if (!dayData.Any()) continue;

                    var dayProd = dayData.Sum(p => p.ProductionMeters ?? 0);
                    var dayRun = dayData.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                    var dayAvgRPM = dayRun.Any(p => (p.RPM ?? 0) > 0) ? (decimal)Math.Round(dayRun.Where(p => (p.RPM ?? 0) > 0).Average(p => (double)p.RPM!.Value), 1) : 0m;
                    var dayAvgPick = dayRun.Any(p => (p.PPI ?? 0) > 0) ? (decimal)Math.Round(dayRun.Where(p => (p.PPI ?? 0) > 0).Average(p => (double)p.PPI!.Value), 2) : 0m;
                    var dayAvgEPI = dayRun.Any(p => (p.EPI ?? 0) > 0) ? (decimal)Math.Round(dayRun.Where(p => (p.EPI ?? 0) > 0).Average(p => (double)p.EPI!.Value), 2) : 0m;
                    
                    decimal dayTotalPick = 0;
                    if (totalPickFormula != null)
                        dayTotalPick = (decimal)_formulaService.Evaluate(totalPickFormula.Expression, new Dictionary<string, double> { { "Production", (double)dayProd }, { "AvgPick", (double)dayAvgPick } });

                    // Shift-wise for the trend
                    var sA = dayData.Where(p => p.ShiftName == "A").ToList();
                    var sB = dayData.Where(p => p.ShiftName == "B").ToList();
                    var sC = dayData.Where(p => p.ShiftName == "C").ToList();

                    var compDto = new GroupWiseComparisonDto
                    {
                        Date = day.ToString("dd MMM"),
                        TotalProduction = Math.Round(dayProd, 1),
                        AvgRPM = dayAvgRPM,
                        AvgPick = dayAvgPick,
                        AvgEPI = dayAvgEPI,
                        TotalPick = Math.Round(dayTotalPick, 0),
                        ShiftAProd = Math.Round(sA.Sum(p => p.ProductionMeters ?? 0), 1),
                        ShiftBProd = Math.Round(sB.Sum(p => p.ProductionMeters ?? 0), 1),
                        ShiftCProd = Math.Round(sC.Sum(p => p.ProductionMeters ?? 0), 1),
                    };

                    // To calculate daily efficiency correctly, we need the exact weighted sum of group efficiencies per shift, matching the Shift Summary Total logic
                    var shiftEffs = new List<decimal>();
                    var dayDet = await _context.MajorDetentionEntries.AsNoTracking().Where(d => d.Date == day).ToListAsync();

                    foreach (var s in new[] { "A", "B", "C" })
                    {
                        decimal weightedSum = 0;
                        int runningLooms = 0;

                        var sData = dayData.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();
                        if (!sData.Any()) continue;

                        foreach (var grp in groups)
                        {
                            var gNos = ParseLoomRanges(grp.LoomRanges);
                            var gData = sData.Where(p => int.TryParse(p.LoomNo, out int ln) && gNos.Contains(ln)).ToList();
                            if (!gData.Any()) continue;

                            var actualProd = gData.Sum(p => p.ProductionMeters ?? 0);
                            var rawRPM = gData.Average(p => (double)(p.RPM ?? 0));
                            var sPickSum = gData.Sum(p => p.PPI ?? 0);
                            var sCount = gData.Count(p => (p.PPI ?? 0) > 0 || (p.EPI ?? 0) > 0);
                            var rawPick = sCount > 0 ? (double)sPickSum / sCount : 0.0;

                            var sCalc = 0.0;
                            if (calcProdFormula != null && rawRPM > 0 && rawPick > 1.25 && gData.Count > 0)
                                sCalc = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> { { "AvgRPM", rawRPM }, { "LoomCount", gData.Count }, { "AvgPPI", rawPick } });

                            var eff = 0m;
                            if (effFormula != null && sCalc > 0)
                                eff = (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> { { "Production", (double)actualProd }, { "CalculatedProduction", sCalc } });

                            var sDetMins = dayDet.Where(d => d.GroupId == grp.GroupId && d.Shift == s
                                && detentionReasonsDict.ContainsKey(d.DetentionReasonId)
                                && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal).Sum(d => d.Minutes);

                            var lossEff = 0m;
                            if (lossEffFormula != null && sDetMins > 0)
                                lossEff = (decimal)_formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double> { { "Minutes", (double)sDetMins } });

                            var totalEff = (totalEffFormula != null) ? (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double> { { "Efficiency", (double)eff }, { "LossEfficiency", (double)lossEff } }) : eff + lossEff;

                            weightedSum += gData.Count * Math.Round(totalEff, 2, MidpointRounding.AwayFromZero);
                            runningLooms += gData.Count;
                        }

                        if (runningLooms > 0)
                        {
                            var sEff = Math.Round(weightedSum / runningLooms, 2);
                            shiftEffs.Add(sEff);
                        }
                    }

                    compDto.AvgEfficiency = shiftEffs.Any() ? Math.Round(shiftEffs.Average(), 2) : 0m;

                    result.DailyComparison.Add(compDto);
                }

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


        private List<int> ParseLoomRanges(string loomRanges)
        {
            var result = new List<int>();
            if (string.IsNullOrEmpty(loomRanges)) return result;

            var ranges = loomRanges.Split(new[] { ',', '&' }, StringSplitOptions.RemoveEmptyEntries);
            foreach (var range in ranges)
            {
                var parts = range.Trim().Split('-');
                if (parts.Length == 2 && int.TryParse(parts[0], out int start) && int.TryParse(parts[1], out int end))
                {
                    for (int i = start; i <= end; i++) result.Add(i);
                }
                else if (int.TryParse(range.Trim(), out int singleLoom))
                {
                    result.Add(singleLoom);
                }
            }
            return result;
        }

        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  2. E-Shed & Jacquard Report
        //  Groups by LoomType from LoomMaster (Using GroupWise DTO structure)
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        // ─────────────────────────────────────────────────────────────
        //  Variance Attribution Helpers (reused by Daily & 7D engines)
        // ─────────────────────────────────────────────────────────────

        /// <summary>
        /// Aggregates DetentionData records for one loom (possibly multi-shift) into
        /// a named category breakdown, mirroring the DetentionData table columns.
        /// </summary>
        private static List<DetentionCategoryDto> BuildDetentionBreakdown(List<DetentionData> detRecords)
        {
            if (!detRecords.Any()) return new List<DetentionCategoryDto>();
            var breakdown = new List<DetentionCategoryDto>();

            var beamKnot = detRecords.Sum(d => d.BeamKnotting ?? 0m);
            var beamGait = detRecords.Sum(d => d.BeamGaitting ?? 0m);
            var reedChg  = detRecords.Sum(d => d.ReedChange ?? 0m);
            var elec     = detRecords.Sum(d => d.Electrical ?? 0m);
            var maint    = detRecords.Sum(d => d.Maintenance ?? 0m);
            var other    = detRecords.Sum(d => d.Other ?? 0m);
            var remarks  = detRecords.Select(d => d.Remarks).FirstOrDefault(r => !string.IsNullOrEmpty(r));

            if (beamKnot > 0) breakdown.Add(new DetentionCategoryDto { Category = "Beam Knotting",  Minutes = beamKnot });
            if (beamGait > 0) breakdown.Add(new DetentionCategoryDto { Category = "Beam Gaitting",  Minutes = beamGait });
            if (reedChg  > 0) breakdown.Add(new DetentionCategoryDto { Category = "Reed Change",     Minutes = reedChg  });
            if (elec     > 0) breakdown.Add(new DetentionCategoryDto { Category = "Electrical",      Minutes = elec     });
            if (maint    > 0) breakdown.Add(new DetentionCategoryDto { Category = "Maintenance",     Minutes = maint    });
            if (other    > 0) breakdown.Add(new DetentionCategoryDto { Category = "Other",           Minutes = other,    Remarks = remarks });

            return breakdown;
        }

        /// <summary>
        /// Computes meter losses/gains attributed to each physical weaving factor,
        /// using the same formula basis as the Group-Wise CalculatedProduction formula:
        ///   Production = RPM × (Eff/100) × Runtime / (PPI × 39.37)
        /// Returns null for each factor if data is insufficient.
        /// </summary>
        private static (decimal? downtimeLoss, decimal? speedLoss, decimal? effLoss, decimal? densityLoss)
            ComputeAttributedLosses(
                decimal baseRpm,    decimal baseEff,    decimal basePpi,    decimal baseRuntime,
                decimal todayRpm,   decimal todayEff,   decimal todayPpi,   decimal todayRuntime)
        {
            if (basePpi <= 1.25m || todayPpi <= 1.25m || baseRpm <= 0 || todayRpm <= 0)
                return (null, null, null, null);

            decimal basePpiConv = basePpi * 39.37m;
            decimal downtimeLoss = baseRpm  * (baseEff / 100m)            * (todayRuntime - baseRuntime) / basePpiConv;
            decimal speedLoss    = (todayRpm - baseRpm) * (baseEff / 100m) *  todayRuntime               / basePpiConv;
            decimal effLoss      = todayRpm  * ((todayEff - baseEff) / 100m) * todayRuntime              / basePpiConv;
            decimal densityLoss  = todayPpi > 1.25m
                ? (1m / todayPpi - 1m / basePpi) * todayRpm * (todayEff / 100m) * todayRuntime / 39.37m
                : 0m;

            return (
                Math.Round(downtimeLoss, 1),
                Math.Round(speedLoss,    1),
                Math.Round(effLoss,      1),
                Math.Round(densityLoss,  1)
            );
        }

        [HttpGet("e-shed-jacquard/filter-options")]
        public async Task<IActionResult> GetEShedJacquardFilterOptions()
        {
            var frames = await _context.LoomMaster
                .Where(l => !string.IsNullOrEmpty(l.NoOfFrames))
                .Select(l => l.NoOfFrames!)
                .Distinct()
                .OrderBy(f => f)
                .ToListAsync();

            var loomTypes = await _context.LoomMaster
                .Where(l => !string.IsNullOrEmpty(l.LoomType))
                .Select(l => l.LoomType!)
                .Distinct()
                .OrderBy(t => t)
                .ToListAsync();

            return Ok(new { frames, loomTypes });
        }

        [HttpGet("e-shed-jacquard")]
        // [PeeVee.API.Attributes.PagePermission("E-Shed & Jacquard Report")]
        public async Task<ActionResult<GroupWiseReportDto>> GetEShedJacquardReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] string? frame,
            [FromQuery] string? frames,
            [FromQuery] string? loomNo,
            [FromQuery] string? sort)
        {
            try
            {
            var targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var startOfMonth = new DateOnly(targetDate.Year, targetDate.Month, 1);
            
            // Fetch Loom Master to get Types
            // Apply Frame filter to Loom Master if provided
            var loomsQuery = _context.LoomMaster.AsQueryable();
            var selectedFrames = (frames ?? frame)?
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Where(f => !string.IsNullOrWhiteSpace(f))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            if (selectedFrames != null && selectedFrames.Count > 0)
            {
                loomsQuery = loomsQuery.Where(l => l.NoOfFrames != null && selectedFrames.Contains(l.NoOfFrames));
            }

            if (!string.IsNullOrWhiteSpace(loomNo) && !string.Equals(loomNo, "All", StringComparison.OrdinalIgnoreCase))
            {
                loomsQuery = loomsQuery.Where(l => l.LoomNo == loomNo);
            }
            var looms = await loomsQuery.ToListAsync();

            // Determine unique Loom Types
            var loomTypes = looms.Select(l => l.LoomType ?? "Other").Distinct().OrderBy(t => t).ToList();

            var sorts = await _context.SortMaster.ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            // Fetch Data
            // Pass filters to specification if needed, or filter in memory since we need full context for some global specs?
            // Actually, we can filter in memory for simplicity given dataset size, or add vars to specs.
            // Let's filter in memory for now on the fetched list if spec doesn't support it easily, 
            // OR better: Filter the production data by Frame/Sort.
            
            var todaySpec = new ProductionFilterSpecification(targetDate, null);
            var todayProdData = await _productionRepo.ListAsync(todaySpec);

            var mtdSpec = new ProductionFilterSpecification(startOfMonth, targetDate, null);
            var mtdProdData = await _productionRepo.ListAsync(mtdSpec);

            // Apply filters to Production Data
            var filteredLoomNos = looms.Select(l => l.LoomNo).ToList();
            todayProdData = todayProdData.Where(p => filteredLoomNos.Contains(p.LoomNo)).ToList();
            mtdProdData = mtdProdData.Where(p => filteredLoomNos.Contains(p.LoomNo)).ToList();

            if (!string.IsNullOrEmpty(sort))
            {
                todayProdData = todayProdData.Where(p => p.SortNo == sort).ToList();
                mtdProdData = mtdProdData.Where(p => p.SortNo == sort).ToList();
            }

            // Apply filters to Looms list based on Sort? 
            // Be careful: A loom might have Sort X today but Sort Y yesterday.
            // If filtering by Sort X, we want to show Looms that ran Sort X.
            // Standard LoomMaster doesn't have "Current Sort". 
            // So `loomTypes` is based on *all* looms (or frame filtered).
            // Then inside the loop we calculate metrics based on `todayProdData` (which is filtered by Sort).
            // So if a Loom Type has 0 production for that Sort, it will show 0s. This matches "Show 0 value if not present".
            // Good.

            // Detentions (Same as GroupWise for global summary, or per type? 
            // "Report is same as group-wise report, just apply filter of loom type"
            // Usually Shift Summary and Plant Avg are global. But if the report is "E-Shed", maybe Plant Avg should be filtered too?
            // But usually "Plant Avg" implies the whole plant. 
            // However, if the user says "same as group-wise report", I'll keep the side panels global for now, OR filter them if "calculate accordingly" applies to everything.
            // Let's assume "calculate accordingly" means the logic for the *groups* (shes) is dynamic. The Shift/Plant summaries might still be global or filtered. 
            // Safest bet: The Shift Summary and Plant Avg should probably reflect the *E-Shed/Jacquard* context if it's a separate report.
            // But "Plant Average" literally means *Plant*.
            // I will compute Shift Summary and Plant Avg based on *all* data for now, consistent with GroupWise. 
            // If the user meant "Calculate *everything* based on these loom types", I'd need to filter everything. 
            // Given "Plant Avg" name, I stick to Global. But "Shift Summary" might be useful to be global too.
            // Re-reading: "E-Shed & Jacquard Report is same as group-wise report", just apply filter of loom type and calculate acoordingly"
            // This might mean: The rows are E-Shed, Jacquard, etc. 
            // Okay, I will implement exactly that. Side panels will match GroupWise (Global).
            
            var todayDetentionSpec = new DetentionFilterSpecification(targetDate);
            var todayDetentions = await _detentionRepo.ListAsync(todayDetentionSpec);
            
            var mtdDetentionSpec = new DetentionFilterSpecification(null, null, startOfMonth, targetDate);
            var mtdDetentions = await _detentionRepo.ListAsync(mtdDetentionSpec);

            // Fetch Additional Info
            var additionalInfo = await _context.ReportAdditionalInfo
                .Where(a => a.Date == targetDate)
                .OrderByDescending(a => a.UpdatedAt)
                .FirstOrDefaultAsync();

            var result = new GroupWiseReportDto();

            if (additionalInfo != null)
            {
                result.Remarks = additionalInfo.Remarks ?? "";
                result.PlantUnitToday = additionalInfo.PlantUnitToday;
                result.PlantUnitUpToDate = additionalInfo.PlantUnitUpToDate;
            }

            // Automate WVG Plant Unit UpToDate calculation
            var mtdAdditionalInfo = await _context.ReportAdditionalInfo
                .Where(a => a.Date >= startOfMonth && a.Date <= targetDate)
                .ToListAsync();
            
            result.PlantUnitUpToDate = mtdAdditionalInfo.Sum(a => a.PlantUnitToday);

            // Global Formula Cache - Fetch necessary formulae once
            var formulaNames = new[] { "AveragePick", "AverageEPI", "CalculatedProduction", "Efficiency", "LossEfficiency", "TotalMajorDetention", "TotalEfficiency", "TotalPick", "MajorDetentionCalculation" };
            var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, targetDate);
            
            var pickFormula = formulaMap["AveragePick"];
            var epiFormula = formulaMap["AverageEPI"];
            var effFormula = formulaMap["Efficiency"];
            var calcProdFormula = formulaMap["CalculatedProduction"];
            var lossEffFormula = formulaMap["LossEfficiency"];
            var totalMajDetFormula = formulaMap["TotalMajorDetention"];
            var totalEffFormula = formulaMap["TotalEfficiency"];
            var totalPickFormula = formulaMap["TotalPick"];
            var detentionFormula = formulaMap["MajorDetentionCalculation"];

            // Fetch Detention Data Early
            var detentionReasonsDict = await _context.DetentionReasons
                .Where(r => r.IsActive)
                .ToDictionaryAsync(r => r.Id, r => r);

            // Fetch MajorDetentionEntries mapped by LoomType
            var majDetQueryTop = _context.MajorDetentionEntries
                .Include(d => d.Reason)
                .Where(d => !string.IsNullOrEmpty(d.LoomType))
                .AsQueryable();
                
            if (!string.IsNullOrEmpty(shift) && shift != "All")
                majDetQueryTop = majDetQueryTop.Where(d => d.Shift == shift);

            var majDetTodayTop = await majDetQueryTop
                .Where(d => d.Date == targetDate)
                .ToListAsync();

            var majDetMtdTop = await majDetQueryTop
                .Where(d => d.Date >= startOfMonth && d.Date <= targetDate)
                .ToListAsync();
            
            var distinctReasons = await _context.DetentionReasons
                .Where(r => r.IsActive)
                .OrderBy(r => r.Sequence)
                .ToListAsync();

            var allDbGroups = await _context.LoomGroups.ToListAsync();

            // SortMaster Metrics Cache (O(1) lookups)
            var sortTotalsCache = new Dictionary<string, (double Epi, double Pick)>();
            foreach (var s in sorts)
            {
                var pDict = new Dictionary<string, double> {
                    { "EPI", (double)(s.EndsInch1 ?? 0) },
                    { "PPI", (double)((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0)) }
                };
                
                double evalPick = pickFormula != null ? _formulaService.Evaluate(pickFormula.Expression, pDict) : 0;
                double evalEpi = epiFormula != null ? _formulaService.Evaluate(epiFormula.Expression, pDict) : 0;
                
                sortTotalsCache[s.SortNo] = (evalEpi, evalPick);
            }

            // MTD Shift Weighted Sum Accumulators for E-Shed (mirrors Group-wise report pattern)
            var eShd_sWeightedSumMtd = new Dictionary<string, decimal> { { "A", 0m }, { "B", 0m }, { "C", 0m } };
            var eShd_sRunningLoomsSumMtd = new Dictionary<string, int> { { "A", 0 }, { "B", 0 }, { "C", 0 } };

            // ── MTD Efficiency: Daily Accumulation (E-Shed) ──
            var mtdDates = mtdProdData.Select(p => p.ProductionDate).Distinct().OrderBy(d => d).ToList();
            var typeShiftWeightedSumMtd = new Dictionary<(string Type, string Shift), decimal>();
            var typeShiftRunningLoomsSumMtd = new Dictionary<(string Type, string Shift), int>();

            foreach (var dayDate in mtdDates)
            {
                var dayDet = majDetMtdTop.Where(d => d.Date == dayDate).ToList();
                foreach (var shiftKey in new[] { "A", "B", "C" })
                {
                    foreach (var type in loomTypes)
                    {
                        var typeLoomNos = looms.Where(l => (l.LoomType ?? "Other") == type).Select(l => l.LoomNo).ToList();
                        var sData = mtdProdData.Where(p => p.ProductionDate == dayDate && p.ShiftName == shiftKey && typeLoomNos.Contains(p.LoomNo) && (p.ProductionMeters ?? 0) > 0).ToList();
                        if (!sData.Any()) continue;

                        var actual = sData.Sum(p => p.ProductionMeters ?? 0);
                        var avgRpm = sData.Average(p => (double)(p.RPM ?? 0));
                        var sLoomsWithSort = sData.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortLookup.ContainsKey(p.SortNo)).ToList();
                        decimal totalPick = 0m;
                        foreach (var l in sLoomsWithSort) if (sortTotalsCache.TryGetValue(l.SortNo!, out var m)) totalPick += (decimal)m.Pick;
                        var pick = sLoomsWithSort.Any() ? Math.Round(totalPick / sLoomsWithSort.Count, 2) : 0m;

                        double dayCalc = 0;
                        if (calcProdFormula != null && avgRpm > 0 && pick > 1.25m && sData.Count > 0)
                            dayCalc = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> { { "AvgRPM", avgRpm }, { "LoomCount", sData.Count }, { "AvgPPI", (double)pick } });

                        var eff = (effFormula != null && dayCalc > 0)
                            ? (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> { { "Production", (double)actual }, { "CalculatedProduction", dayCalc } })
                            : 0m;

                        var detMins = dayDet.Where(d => string.Equals(d.LoomType, type, StringComparison.OrdinalIgnoreCase) && d.Shift == shiftKey && detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal).Sum(d => d.Minutes);
                        var loss = (lossEffFormula != null && detMins > 0) ? (decimal)_formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double> { { "Minutes", (double)detMins } }) : 0m;
                        var total = (totalEffFormula != null) ? (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double> { { "Efficiency", (double)eff }, { "LossEfficiency", (double)loss } }) : eff + loss;

                        eShd_sWeightedSumMtd[shiftKey] += sData.Count * total;
                        eShd_sRunningLoomsSumMtd[shiftKey] += sData.Count;
                        
                        var key = (type, shiftKey);
                        typeShiftWeightedSumMtd[key] = typeShiftWeightedSumMtd.GetValueOrDefault(key) + sData.Count * total;
                        typeShiftRunningLoomsSumMtd[key] = typeShiftRunningLoomsSumMtd.GetValueOrDefault(key) + sData.Count;
                    }
                }
            }


            // Create "Groups" based on Loom Types
            var loomGroupNameMap = new Dictionary<string, string>();
            foreach (var type in loomTypes)
            {
                var typeLoomNos = looms.Where(l => (l.LoomType ?? "Other") == type).Select(l => l.LoomNo).ToList();
                foreach (var lNo in typeLoomNos) loomGroupNameMap[lNo] = type;
                
                // For LoomType mapping, we don't need groupIdsForType anymore in E-Shed
                // We will directly query the LoomType string in the loop
                
                var groupToday = todayProdData.Where(p => typeLoomNos.Contains(p.LoomNo)).ToList();
                var groupMtd = mtdProdData.Where(p => typeLoomNos.Contains(p.LoomNo)).ToList();

                // Reuse logic for E-Shed shift metrics
                  ShiftMetricsDto CalcShiftMetrics(string shiftName)
                {
                    // Only consider looms where ProductionMeters > 0 (running)
                    var sData = groupToday.Where(p => p.ShiftName == shiftName && (p.ProductionMeters ?? 0) > 0).ToList();
                    
                    // Actual Production = Sum(ProductionMeters) for running looms
                    var actualProduction = sData.Sum(p => p.ProductionMeters ?? 0);
                    
                    var shiftCalcProd = 0.0;
                    // We already fetched calcProdFormula at the top. 
                    // If we need E-Shed specific one, we should have fetched it with that scope.
                    // For now, using the one from formulaMap.
                    
                    // Calculate Shift-specific Averages for the shift efficiency
                    var shiftAvgRpm = sData.Any() ? Math.Round(sData.Average(p => (double)(p.RPM ?? 0)), 2) : 0;
                    
                    var sLoomsWithSort = sData.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortLookup.ContainsKey(p.SortNo)).ToList();
                    var shiftTotalPick = 0m;
                    var shiftTotalEpi = 0m;
                    foreach(var loom in sLoomsWithSort) {
                        if (sortTotalsCache.TryGetValue(loom.SortNo!, out var metrics)) {
                            shiftTotalPick += (decimal)metrics.Pick;
                            shiftTotalEpi += (decimal)metrics.Epi;
                        }
                    }
                    var shiftPick = sLoomsWithSort.Any() ? Math.Round(shiftTotalPick / sLoomsWithSort.Count, 2) : 0m;
                    var shiftEpi = sLoomsWithSort.Any() ? Math.Round(shiftTotalEpi / sLoomsWithSort.Count, 2) : 0m;
                    
                    var runningLoomCount = sData.Count;
                    if (calcProdFormula != null && shiftAvgRpm > 0 && shiftPick > 1.25m && runningLoomCount > 0)
                    {
                        shiftCalcProd = Math.Round(_formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                        {
                            { "AvgRPM", (double)shiftAvgRpm },
                            { "LoomCount", (double)runningLoomCount },
                            { "AvgPPI", (double)shiftPick }
                        }), 2, MidpointRounding.AwayFromZero);
                    }
                    
                    var eff = 0m;
                    if (effFormula != null && shiftCalcProd > 0)
                    {
                        eff = (decimal)Math.Round(_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                        {
                            { "Production", (double)actualProduction },
                            { "CalculatedProduction", shiftCalcProd }
                        }), 2, MidpointRounding.AwayFromZero);
                    }
                    else
                    {
                        eff = shiftCalcProd > 0 ? (decimal)Math.Round(((double)actualProduction / shiftCalcProd) * 100, 2, MidpointRounding.AwayFromZero) : 0m;
                    }
                    
                    var shiftDetentions = majDetTodayTop
                        .Where(d => string.Equals(d.LoomType, type, StringComparison.OrdinalIgnoreCase) && d.Shift == shiftName)
                        .ToList();
                    
                    var calculatedDetentionMins = shiftDetentions
                        .Where(d => detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal)
                        .Sum(d => d.Minutes);
                        
                    var lossEff = 0m;
                    if (lossEffFormula != null && calculatedDetentionMins > 0)
                    {
                        lossEff = (decimal)_formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double>
                        {
                            { "Minutes", (double)calculatedDetentionMins }
                        });
                    }

                    var totalEff = eff + lossEff;
                    if (totalEffFormula != null)
                    {
                        totalEff = (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double>
                        {
                            { "Efficiency", (double)eff },
                            { "LossEfficiency", (double)lossEff }
                        });
                    }
                    
                    return new ShiftMetricsDto
                    {
                        Production = actualProduction,
                        Efficiency = eff,
                        LossEfficiency = (decimal)Math.Round((double)lossEff, 2, MidpointRounding.AwayFromZero),
                        TotalEfficiency = (decimal)Math.Round((double)totalEff, 2, MidpointRounding.AwayFromZero),
                        EPI = shiftEpi,
                        Pick = shiftPick,
                        RPM = (decimal)shiftAvgRpm,
                        CalculatedProduction = (decimal)shiftCalcProd,
                        RunningLooms = sData.Count
                    };
                }

                // Group Metrics Today - Only consider looms with ProductionMeters > 0 (running)
                var todayRunning = groupToday.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                var mtdRunning = groupMtd.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                var mtdTotalMeters = mtdRunning.Sum(p => p.ProductionMeters ?? 0m);

                var todayLoomsWithSort = todayRunning.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortLookup.ContainsKey(p.SortNo)).ToList();
                var todayTotalEpi = 0m;
                var todayTotalPick = 0m;
                foreach(var loom in todayLoomsWithSort) {
                    if (sortTotalsCache.TryGetValue(loom.SortNo!, out var metrics)) {
                        todayTotalEpi += (decimal)metrics.Epi;
                        todayTotalPick += (decimal)metrics.Pick;
                    }
                }
                var todayEpi = todayLoomsWithSort.Any() ? Math.Round(todayTotalEpi / todayLoomsWithSort.Count, 2) : 0m;
                var todayPick = todayLoomsWithSort.Any() ? Math.Round(todayTotalPick / todayLoomsWithSort.Count, 2) : 0m;

                var mtdLoomsWithSort = mtdRunning.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortLookup.ContainsKey(p.SortNo)).ToList();
                var mtdTotalEpi = 0m;
                var mtdTotalPick = 0m;
                foreach(var loom in mtdLoomsWithSort) {
                    if (sortTotalsCache.TryGetValue(loom.SortNo!, out var metrics)) {
                        mtdTotalEpi += (decimal)metrics.Epi;
                        mtdTotalPick += (decimal)metrics.Pick;
                    }
                }
                var mtdEpi = mtdLoomsWithSort.Any() ? Math.Round(mtdTotalEpi / mtdLoomsWithSort.Count, 2) : 0m;
                var mtdPick = mtdLoomsWithSort.Any() ? Math.Round(mtdTotalPick / mtdLoomsWithSort.Count, 2) : 0m;

                var todayAvgRpm = todayRunning.Any() ? Math.Round(todayRunning.Average(p => (double)(p.RPM ?? 0)), 2) : 0;
                var mtdAvgRpm = mtdRunning.Any() ? Math.Round(mtdRunning.Average(p => (double)(p.RPM ?? 0)), 2) : 0;

                var shiftA_E = CalcShiftMetrics("A");
                var shiftB_E = CalcShiftMetrics("B");
                var shiftC_E = CalcShiftMetrics("C");

                // Compute per-shift MTD metrics (TotalEfficiency) to feed the Shift Summary UpToDate
                ShiftMetricsDto CalcShiftMetricsMtd(string shiftName)
                {
                    var sData = groupMtd.Where(p => p.ShiftName == shiftName && (p.ProductionMeters ?? 0) > 0).ToList();
                    var actualProd = sData.Sum(p => p.ProductionMeters ?? 0);
                    var shiftAvgRpm = sData.Any() ? Math.Round(sData.Average(p => (double)(p.RPM ?? 0)), 2) : 0;
                    var sLoomsWithSort = sData.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortLookup.ContainsKey(p.SortNo)).ToList();
                    var shiftTotalPick = 0m;
                    foreach (var loom in sLoomsWithSort)
                        if (sortTotalsCache.TryGetValue(loom.SortNo!, out var sm)) shiftTotalPick += (decimal)sm.Pick;
                    var shiftPick = sLoomsWithSort.Any() ? Math.Round(shiftTotalPick / sLoomsWithSort.Count, 2) : 0m;
                    var shiftCalcProd = 0.0;
                    if (calcProdFormula != null && shiftAvgRpm > 0 && shiftPick > 1.25m && sData.Count > 0)
                        shiftCalcProd = Math.Round(_formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> { { "AvgRPM", (double)shiftAvgRpm }, { "LoomCount", (double)sData.Count }, { "AvgPPI", (double)shiftPick } }), 2, MidpointRounding.AwayFromZero);
                    var eff = 0m;
                    if (effFormula != null && shiftCalcProd > 0)
                        eff = (decimal)Math.Round(_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> { { "Production", (double)actualProd }, { "CalculatedProduction", shiftCalcProd } }), 2, MidpointRounding.AwayFromZero);
                    var shiftDetMins = majDetMtdTop.Where(d => string.Equals(d.LoomType, type, StringComparison.OrdinalIgnoreCase) && d.Shift == shiftName && detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal).Sum(d => d.Minutes);
                    var lossEff = 0m;
                    if (lossEffFormula != null && shiftDetMins > 0)
                        lossEff = (decimal)_formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double> { { "Minutes", (double)shiftDetMins } });
                    var totalEff = (totalEffFormula != null) ? (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double> { { "Efficiency", (double)eff }, { "LossEfficiency", (double)lossEff } }) : eff + lossEff;
                    return new ShiftMetricsDto { Production = actualProd, Efficiency = eff, LossEfficiency = Math.Round(lossEff, 2), TotalEfficiency = Math.Round(totalEff, 2), RunningLooms = sData.Count };
                }

                var mtdShiftA_E = CalcShiftMetricsMtd("A");
                var mtdShiftB_E = CalcShiftMetricsMtd("B");
                var mtdShiftC_E = CalcShiftMetricsMtd("C");

                // Override bulk MTD efficiency with accumulated value
                void OverrideEShedMTD(ShiftMetricsDto dto, string shift) {
                    var k = (type, shift);
                    if (typeShiftRunningLoomsSumMtd.TryGetValue(k, out int lms) && lms > 0)
                        dto.TotalEfficiency = Math.Round(typeShiftWeightedSumMtd[k] / lms, 2);
                }
                OverrideEShedMTD(mtdShiftA_E, "A");
                OverrideEShedMTD(mtdShiftB_E, "B");
                OverrideEShedMTD(mtdShiftC_E, "C");


                var mtdCalcProdTotal_E = 0.0;
                var mtdFormula_E = await _formulaService.GetEffectiveFormulaAsync("CalculatedProduction", targetDate, "E-Shed");
                if (mtdFormula_E != null && mtdAvgRpm > 0 && mtdPick > 1.25m)
                {
                    mtdCalcProdTotal_E = _formulaService.Evaluate(mtdFormula_E.Expression, new Dictionary<string, double>
                    {
                        { "AvgRPM", mtdAvgRpm },
                        { "LoomCount", mtdRunning.Count },
                        { "AvgPPI", (double)mtdPick }
                    });
                }
                
                var mtdEff = 0m;
                if (effFormula != null && mtdCalcProdTotal_E > 0)
                {
                    mtdEff = (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                    {
                        { "Production", (double)mtdTotalMeters },
                        { "CalculatedProduction", mtdCalcProdTotal_E }
                    });
                }
                else
                {
                    mtdEff = mtdCalcProdTotal_E > 0 ? (decimal)(((double)mtdTotalMeters / mtdCalcProdTotal_E) * 100) : 0m; // Fallback
                }

                var todayActualProd_E = shiftA_E.Production + shiftB_E.Production + shiftC_E.Production;
                var todayCalcProdTotal_E = 0.0;
                if (mtdFormula_E != null && todayAvgRpm > 0 && todayPick > 1.25m)
                {
                    todayCalcProdTotal_E = _formulaService.Evaluate(mtdFormula_E.Expression, new Dictionary<string, double>
                    {
                        { "AvgRPM", todayAvgRpm },
                        { "LoomCount", todayRunning.Count },
                        { "AvgPPI", (double)todayPick }
                    });
                }
                
                var allShifts_E = new[] { shiftA_E, shiftB_E, shiftC_E };
                var runningShifts_E = allShifts_E.Where(s => s.Production > 0 || (s.RPM > 0 && s.CalculatedProduction > 0)).ToList();

                // Group Efficiency (Today) - Standardized Simple Average of Shifts
                var todayEff = runningShifts_E.Any() ? runningShifts_E.Average(s => s.Efficiency) : 0m;
                var todayLossEff = runningShifts_E.Any() ? runningShifts_E.Average(s => s.LossEfficiency) : 0m;

                var totalTodayEff = todayEff + todayLossEff;
                if (totalEffFormula != null)
                {
                    totalTodayEff = (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double>
                    {
                        { "Efficiency", (double)todayEff },
                        { "LossEfficiency", (double)todayLossEff }
                    });
                }
                totalTodayEff = Math.Round(totalTodayEff, 2);

                // today variables like todayLoomsWithSort, todayTotalEpi, todayTotalPick, todayEpi, todayPick already declared above

                // variables like mtdLoomsWithSort, mtdTotalEpi, mtdTotalPick, mtdEpi, mtdPick already declared above

                // â”€â”€ Detentions (Per Group) â”€â”€
                var groupDetentions = new List<DetentionSummaryMetricDto>();
                
                string FormatTime(decimal min) 
                {
                    var roundedMins = Math.Round(min, MidpointRounding.AwayFromZero);
                    return roundedMins.ToString("0");
                }
                
                var totalingReasonIds = distinctReasons.Where(r => !r.ExcludeFromTotal).Select(r => r.Id).ToList();
                var excludedReasonIds = distinctReasons.Where(r => r.ExcludeFromTotal).Select(r => r.Id).ToList();

                decimal totalGroupMinsToday = (decimal)majDetTodayTop
                    .Where(d => string.Equals(d.LoomType, type, StringComparison.OrdinalIgnoreCase) && totalingReasonIds.Contains(d.DetentionReasonId))
                    .Sum(d => d.Minutes);
                    
                decimal totalGroupMinsMtd = (decimal)majDetMtdTop
                    .Where(d => string.Equals(d.LoomType, type, StringComparison.OrdinalIgnoreCase) && totalingReasonIds.Contains(d.DetentionReasonId))
                    .Sum(d => d.Minutes);

                foreach (var reasonId in totalingReasonIds)
                {
                    decimal reasonMinsToday = (decimal)majDetTodayTop
                        .Where(d => string.Equals(d.LoomType, type, StringComparison.OrdinalIgnoreCase) && d.DetentionReasonId == reasonId)
                        .Sum(d => d.Minutes);
                        
                    decimal reasonMinsMtd = (decimal)majDetMtdTop
                        .Where(d => string.Equals(d.LoomType, type, StringComparison.OrdinalIgnoreCase) && d.DetentionReasonId == reasonId)
                        .Sum(d => d.Minutes);

                    var reasonObj = distinctReasons.First(r => r.Id == reasonId);
                    groupDetentions.Add(new DetentionSummaryMetricDto
                    {
                        Reason = reasonObj.ReasonName,
                        Today = FormatTime(reasonMinsToday),
                        UpToDate = FormatTime(reasonMinsMtd),
                        ExcludeFromTotal = false
                    });
                }

                foreach (var reasonId in excludedReasonIds)
                {
                    decimal reasonMinsToday = (decimal)majDetTodayTop
                        .Where(d => string.Equals(d.LoomType, type, StringComparison.OrdinalIgnoreCase) && d.DetentionReasonId == reasonId)
                        .Sum(d => d.Minutes);
                        
                    decimal reasonMinsMtd = (decimal)majDetMtdTop
                        .Where(d => string.Equals(d.LoomType, type, StringComparison.OrdinalIgnoreCase) && d.DetentionReasonId == reasonId)
                        .Sum(d => d.Minutes);

                    var reasonObj = distinctReasons.First(r => r.Id == reasonId);
                    groupDetentions.Add(new DetentionSummaryMetricDto
                    {
                        Reason = reasonObj.ReasonName,
                        Today = FormatTime(reasonMinsToday),
                        UpToDate = FormatTime(reasonMinsMtd),
                        ExcludeFromTotal = true
                    });
                }

                // ── Sort Production (Per Group) ──
                var groupSortProduction = new List<SortProductionItemDto>();
                var allGroupSortNos = groupToday.Select(p => p.SortNo).Concat(groupMtd.Select(p => p.SortNo))
                    .Distinct().Where(s => !string.IsNullOrEmpty(s)).ToList();

                foreach (var sortNo in allGroupSortNos)
                {
                    var sTodayData = groupToday.Where(p => p.SortNo == sortNo).ToList();
                    var sMtdData = groupMtd.Where(p => p.SortNo == sortNo).ToList();
                    
                    var combined = sTodayData.Concat(sMtdData).ToList();
                    var runningCombined = combined.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                    var avgSpeed = runningCombined.Any() ? runningCombined.Average(p => (decimal)(p.RPM ?? 0)) : 0;

                    // Calculate Efficiency for this sort in this group (today)
                    decimal sortEff = 0m;
                    var sTodayRunning = sTodayData.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                    if (sTodayRunning.Any())
                    {
                        var sortActualProd = sTodayRunning.Sum(p => p.ProductionMeters ?? 0);
                        var sortAvgRpm = (double)sTodayRunning.Average(p => p.RPM ?? 0);
                        if (sortTotalsCache.TryGetValue(sortNo!, out var sm))
                        {
                            var pick = sm.Pick;
                            if (sortAvgRpm > 0 && pick > 1.25 && calcProdFormula != null)
                            {
                                var calcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                                {
                                    { "AvgRPM", sortAvgRpm },
                                    { "LoomCount", sTodayRunning.Count },
                                    { "AvgPPI", pick }
                                });
                                
                                if (calcProd > 0 && effFormula != null)
                                {
                                    sortEff = (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                                    {
                                        { "Production", (double)sortActualProd },
                                        { "CalculatedProduction", calcProd }
                                    });
                                }
                            }
                        }
                    }

                    groupSortProduction.Add(new SortProductionItemDto
                    {
                        SortName = sortNo!,
                        AvgSpeed = Math.Round(avgSpeed, 0),
                        TodayMeters = Math.Round(sTodayData.Sum(p => p.ProductionMeters ?? 0), 1),
                        UpToDateMeters = Math.Round(sMtdData.Sum(p => p.ProductionMeters ?? 0), 1),
                        AvgEfficiency = Math.Round(sortEff, 2)
                    });
                }

                // ── Loom Details (Per Group - Machine Wise) ──
                var groupLoomDetails = new List<LoomSortProductionDto>();
                var groupLoomNos = typeLoomNos.Select(n => n.ToString()).ToList();
                
                foreach (var lNo in groupLoomNos)
                {
                    var lToday = groupToday.Where(p => p.LoomNo == lNo).ToList();
                    var lMtd = groupMtd.Where(p => p.LoomNo == lNo).ToList();
                    
                    if (lToday.Any() || lMtd.Any())
                    {
                        var sA = lToday.FirstOrDefault(p => p.ShiftName == "A");
                        var sB = lToday.FirstOrDefault(p => p.ShiftName == "B");
                        var sC = lToday.FirstOrDefault(p => p.ShiftName == "C");

                        // We can reuse the CalcShiftMetrics logic or similar simple aggregation
                        // For efficiency at loom level, we use (Production / CalcProd) * 100
                        decimal GetLoomEff(DailyProduction? p)
                        {
                            if (p == null || (p.ProductionMeters ?? 0) <= 0) return 0m;
                            
                            // Get Pick/EPI for this loom's sort
                            if (!string.IsNullOrEmpty(p.SortNo) && sortTotalsCache.TryGetValue(p.SortNo, out var m))
                            {
                                var rpm = (double)(p.RPM ?? 0);
                                var pick = m.Pick;
                                if (rpm > 0 && pick > 1.25 && calcProdFormula != null)
                                {
                                    var calcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                                    {
                                        { "AvgRPM", rpm },
                                        { "LoomCount", 1.0 },
                                        { "AvgPPI", pick }
                                    });
                                    
                                    if (calcProd > 0 && effFormula != null)
                                    {
                                        return (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                                        {
                                            { "Production", (double)(p.ProductionMeters ?? 0) },
                                            { "CalculatedProduction", calcProd }
                                        });
                                    }
                                    return calcProd > 0 ? (decimal)((double)(p.ProductionMeters ?? 0) / calcProd * 100.0) : 0m;
                                }
                            }
                            return 0m;
                        }

                        var fallbackSortNo = lToday.FirstOrDefault(p => !string.IsNullOrEmpty(p.SortNo))?.SortNo
                            ?? lMtd.OrderByDescending(p => p.ProductionDate).FirstOrDefault(p => !string.IsNullOrEmpty(p.SortNo))?.SortNo
                            ?? "";

                        var detail = new LoomSortProductionDto
                        {
                            LoomNo = lNo,
                            VarietyPickA = !string.IsNullOrEmpty(sA?.SortNo) ? sA.SortNo : fallbackSortNo,
                            MeterA = Math.Round(sA?.ProductionMeters ?? 0, 1),
                            EffA = Math.Round(GetLoomEff(sA), 2),
                            VarietyPickB = !string.IsNullOrEmpty(sB?.SortNo) ? sB.SortNo : fallbackSortNo,
                            MeterB = Math.Round(sB?.ProductionMeters ?? 0, 1),
                            EffB = Math.Round(GetLoomEff(sB), 2),
                            VarietyPickC = !string.IsNullOrEmpty(sC?.SortNo) ? sC.SortNo : fallbackSortNo,
                            MeterC = Math.Round(sC?.ProductionMeters ?? 0, 1),
                            EffC = Math.Round(GetLoomEff(sC), 2),
                            AvgMeter = Math.Round(lToday.Sum(p => p.ProductionMeters ?? 0), 1),
                        };
                        
                        // Today's Avg Eff for this machine
                        var machineShifts = new[] { detail.EffA, detail.EffB, detail.EffC }.Where(e => e > 0).ToList();
                        detail.AvgEff = machineShifts.Any() ? Math.Round(machineShifts.Average(), 2) : 0m;

                        groupLoomDetails.Add(detail);
                    }
                }

                string rangeStr; 
                // Create a simplified range string or count
                if (typeLoomNos.Any())
                    rangeStr = $"{typeLoomNos.Count} Looms";
                else 
                    rangeStr = "0 Looms";

                var todayAvgRpm_E = todayRunning.Any() ? Math.Round(todayRunning.Average(p => (double)(p.RPM ?? 0)), 2) : 0;
                // mtdAvgRpm already declared

                // Standardized MTD Efficiency using accumulated shifts
                var runMtd_E = new[] { mtdShiftA_E, mtdShiftB_E, mtdShiftC_E }.Where(s => s.Production > 0 || (s.RPM > 0 && s.CalculatedProduction > 0)).ToList();
                var totalMtdEff = runMtd_E.Any() ? Math.Round(runMtd_E.Average(s => s.TotalEfficiency), 2) : 0m;


                var groupShiftSummary = new List<ShiftSummaryDto>
                {
                    new ShiftSummaryDto
                    {
                        Shift = "A",
                        Production = new MetricPairDto { Today = shiftA_E.Production, UpToDate = mtdShiftA_E.Production },
                        Efficiency = new MetricPairDto { Today = shiftA_E.TotalEfficiency, UpToDate = mtdShiftA_E.TotalEfficiency }
                    },
                    new ShiftSummaryDto
                    {
                        Shift = "B",
                        Production = new MetricPairDto { Today = shiftB_E.Production, UpToDate = mtdShiftB_E.Production },
                        Efficiency = new MetricPairDto { Today = shiftB_E.TotalEfficiency, UpToDate = mtdShiftB_E.TotalEfficiency }
                    },
                    new ShiftSummaryDto
                    {
                        Shift = "C",
                        Production = new MetricPairDto { Today = shiftC_E.Production, UpToDate = mtdShiftC_E.Production },
                        Efficiency = new MetricPairDto { Today = shiftC_E.TotalEfficiency, UpToDate = mtdShiftC_E.TotalEfficiency }
                    }
                };

                result.Groups.Add(new GroupProductionDto
                {
                    GroupId = 0, // No ID for dynamic types
                    GroupName = type,
                    LoomRanges = rangeStr,
                    ShiftA = shiftA_E,
                    ShiftB = shiftB_E,
                    ShiftC = shiftC_E,
                    ShiftSummary = groupShiftSummary,
                    TotalMeters = new MetricPairDto { Today = todayActualProd_E, UpToDate = mtdTotalMeters },
                    AverageEfficiency = new MetricPairDto { Today = totalTodayEff, UpToDate = totalMtdEff },
                    AvgEPI = new MetricPairDto { Today = todayEpi, UpToDate = mtdEpi },
                    AvgPick = new MetricPairDto { Today = todayPick, UpToDate = mtdPick },
                    AvgRPM = new MetricPairDto { Today = (decimal)todayAvgRpm_E, UpToDate = (decimal)mtdAvgRpm },
                    Detentions = groupDetentions,
                    SortProduction = groupSortProduction.OrderByDescending(s => s.TodayMeters).ThenByDescending(s => s.UpToDateMeters).ToList(),
                    LoomDetails = groupLoomDetails.OrderBy(l => l.LoomNo).ToList()
                });
            }

            // Calculations for Shift Summary (Global)
            foreach (var s in new[] { "A", "B", "C" })
            {
                var sToday = todayProdData.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();
                var sMtd = mtdProdData.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();
                
                // Efficiency: Average of groups for Today
                // Today efficiency: Weighted Average of all types for this shift as per approved spreadsheet logic
                var sWeightedEffRaw = result.Groups.Sum(g => {
                    var metrics = (s == "A") ? g.ShiftA : (s == "B") ? g.ShiftB : g.ShiftC;
                    return metrics.RunningLooms * metrics.TotalEfficiency;
                });
                var sTotalRunningLooms = result.Groups.Sum(g => {
                    var metrics = (s == "A") ? g.ShiftA : (s == "B") ? g.ShiftB : g.ShiftC;
                    return metrics.RunningLooms;
                });
                var sEffToday = sTotalRunningLooms > 0 
                    ? Math.Round(sWeightedEffRaw / sTotalRunningLooms, 2, MidpointRounding.AwayFromZero)
                    : 0m;

                result.ShiftSummary.Add(new ShiftSummaryDto
                {
                    Shift = s,
                    Production = new MetricPairDto { 
                        Today = sToday.Sum(p => p.ProductionMeters ?? 0), 
                        UpToDate = sMtd.Sum(p => p.ProductionMeters ?? 0) 
                    },
                    Efficiency = new MetricPairDto { 
                        Today = sEffToday,
                        // UpToDate uses formula-computed TotalEfficiency weighted average (not raw DB Efficiency column)
                        UpToDate = eShd_sRunningLoomsSumMtd[s] > 0 ? Math.Round(eShd_sWeightedSumMtd[s] / eShd_sRunningLoomsSumMtd[s], 2, MidpointRounding.AwayFromZero) : 0m
                    }
                });
            }

            // â”€â”€ Sort-wise Loom Details for Comparison Card â”€â”€
            var sortLoomDetails = new List<SortLoomMetricDto>();
            var todaySortLoomGroups = todayProdData.GroupBy(p => new { p.SortNo, p.LoomNo });
            foreach (var g in todaySortLoomGroups)
            {
                var sortNo = g.Key.SortNo;
                var lNo = g.Key.LoomNo;
                var groupName = loomGroupNameMap.TryGetValue(lNo, out var gn) ? gn : "Unknown";
                
                var items = g.ToList();
                var actualProd = items.Sum(p => p.ProductionMeters ?? 0);
                var runningItems = items.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                var avgRpm = runningItems.Any() ? (double)runningItems.Average(p => p.RPM ?? 0) : 0.0;
                
                // Today's Avg Eff for this machine-sort combo (simple average of active shifts with eff > 0)
                var shiftEffs = new List<decimal>();
                foreach (var item in items)
                {
                    if ((item.ProductionMeters ?? 0) > 0 && !string.IsNullOrEmpty(sortNo) && sortTotalsCache.TryGetValue(sortNo, out var sm))
                    {
                        var rpm = (double)(item.RPM ?? 0);
                        var pick = sm.Pick;
                        if (rpm > 0 && pick > 1.25 && calcProdFormula != null)
                        {
                            var calcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                            {
                                { "AvgRPM", rpm },
                                { "LoomCount", 1.0 },
                                { "AvgPPI", pick }
                            });
                            
                            if (calcProd > 0 && effFormula != null)
                            {
                                var shiftEff = (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                                {
                                    { "Production", (double)(item.ProductionMeters ?? 0) },
                                    { "CalculatedProduction", calcProd }
                                });
                                if (shiftEff > 0)
                                {
                                    shiftEffs.Add(Math.Round(shiftEff, 2));
                                }
                            }
                        }
                    }
                }
                decimal eff = shiftEffs.Any() ? Math.Round(shiftEffs.Average(), 2) : 0m;
                
                sortLoomDetails.Add(new SortLoomMetricDto
                {
                    SortName = sortNo ?? "",
                    LoomNo = lNo,
                    LoomType = groupName,
                    RPM = Math.Round((decimal)avgRpm, 0),
                    Meter = Math.Round(actualProd, 1),
                    Efficiency = Math.Round(eff, 2)
                });
            }
            result.SortLoomDetails = sortLoomDetails;

            // Plant Averages (Global) - Filter by ProductionMeters > 0
            var todayRunningData = todayProdData.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
            var mtdRunningData = mtdProdData.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();

            var plantTodaySorts = todayRunningData.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortLookup.ContainsKey(p.SortNo)).Select(p => sortLookup[p.SortNo!]).ToList();
            var plantMtdSorts = mtdRunningData.Where(p => !string.IsNullOrEmpty(p.SortNo) && sortLookup.ContainsKey(p.SortNo)).Select(p => sortLookup[p.SortNo!]).ToList();

            var plantTotalProdToday = todayRunningData.Sum(p => p.ProductionMeters ?? 0);
            var plantTotalProdMtd = mtdRunningData.Sum(p => p.ProductionMeters ?? 0);

            double GetSimpleAvgPick(List<DailyProduction> data)
            {
                var running = data.Where(p => (p.RPM ?? 0) > 0 && !string.IsNullOrEmpty(p.SortNo) && sortLookup.ContainsKey(p.SortNo)).ToList();
                if (!running.Any()) return 0;
                return Math.Round(running.Average(p => 
                {
                    var s = sortLookup[p.SortNo!];
                    return (double)((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0));
                }), 2, MidpointRounding.AwayFromZero);
            }

            // Weighted calculations for Plant Averages based on total 3-shift production volume contribution
            decimal plantTotalRunToday = (decimal)result.Groups.Sum(g => g.ShiftA.RunningLooms + g.ShiftB.RunningLooms + g.ShiftC.RunningLooms);
            
            var plantAvgPickTodayWeighted = plantTotalRunToday > 0 
                ? (double)(result.Groups.Sum(g => (decimal)(g.ShiftA.RunningLooms + g.ShiftB.RunningLooms + g.ShiftC.RunningLooms) * g.AvgPick.Today) / plantTotalRunToday)
                : 0.0;

            var plantAvgEpiToday = plantTotalRunToday > 0 
                ? result.Groups.Sum(g => (decimal)(g.ShiftA.RunningLooms + g.ShiftB.RunningLooms + g.ShiftC.RunningLooms) * g.AvgEPI.Today) / plantTotalRunToday
                : Math.Round(plantTodaySorts.Any() ? plantTodaySorts.Average(s => s.EndsInch1 ?? 0m) : 0m, 2, MidpointRounding.AwayFromZero);

            var plantAvgRpmToday = plantTotalRunToday > 0 
                ? result.Groups.Sum(g => (decimal)(g.ShiftA.RunningLooms + g.ShiftB.RunningLooms + g.ShiftC.RunningLooms) * g.AvgRPM.Today) / plantTotalRunToday
                : Math.Round(todayProdData.Any(p => (p.ProductionMeters ?? 0) > 0) ? todayProdData.Where(p => (p.ProductionMeters ?? 0) > 0).Average(p => (decimal)(p.RPM ?? 0)) : 0m, 2, MidpointRounding.AwayFromZero);

            var plantAvgPickMtd = GetSimpleAvgPick(mtdRunningData);
            var simpleAvgPickToday = GetSimpleAvgPick(todayRunningData);
            
            // Today's Total Pick = 39.37 * (Today's Total production A+B+C) * Todays Avg Pick
            // User instruction: Total Pick logic remains simple average (it was correct earlier)
            var totalPickToday = totalPickFormula != null 
                ? (decimal)_formulaService.Evaluate(totalPickFormula.Expression, new Dictionary<string, double> 
                {
                    { "Production", (double)plantTotalProdToday },
                    { "AvgPick", (double)simpleAvgPickToday }
                })
                : 0m;
            
            var totalPickMtd = totalPickFormula != null
                ? (decimal)_formulaService.Evaluate(totalPickFormula.Expression, new Dictionary<string, double> 
                {
                    { "Production", (double)plantTotalProdMtd },
                    { "AvgPick", (double)plantAvgPickMtd }
                })
                : 0m;

            result.PlantAvg = new PlantAvgDto
            {
                AvgPick = new MetricPairDto { Today = (decimal)Math.Round(plantAvgPickTodayWeighted, 2, MidpointRounding.AwayFromZero), UpToDate = (decimal)plantAvgPickMtd },
                AvgEPI = new MetricPairDto { 
                    Today = Math.Round(plantAvgEpiToday, 2, MidpointRounding.AwayFromZero), 
                    UpToDate = Math.Round(plantMtdSorts.Any() ? plantMtdSorts.Average(s => s.EndsInch1 ?? 0m) : 0m, 2, MidpointRounding.AwayFromZero) 
                },
                AvgRPM = new MetricPairDto { 
                    Today = Math.Round(plantAvgRpmToday, 2, MidpointRounding.AwayFromZero), 
                    UpToDate = Math.Round(mtdProdData.Any(p => (p.ProductionMeters ?? 0) > 0) ? mtdProdData.Where(p => (p.ProductionMeters ?? 0) > 0).Average(p => (decimal)(p.RPM ?? 0)) : 0m, 2, MidpointRounding.AwayFromZero) 
                },
                TotalPick = new MetricPairDto { 
                    Today = (decimal)Math.Round((double)totalPickToday, 2, MidpointRounding.AwayFromZero), 
                    UpToDate = (decimal)Math.Round((double)totalPickMtd, 2, MidpointRounding.AwayFromZero) 
                }
            };

            // E-Shed Jacquard Report detentions are returned per Loom Type inside the `Groups` array, 
            // so we don't need to populate `result.MajorDetentions` as a global list anymore.
            // (Previously this was done here)

            return Ok(result);
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Error in E-Shed Report: {ex.Message} \n {ex.StackTrace}");
                return StatusCode(500, new { Message = ex.Message, Trace = ex.StackTrace });
            }
        }

        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  3. Knotting & Gaitting Report
        //  Derived from StopMinutes in DailyProduction. 
        //  Looms with beam changes (different BeamNo across records) 
        //  = Knotting; other stops = Gaitting.
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  3. Knotting & Gaitting Report
        //  Source: KnottingGaittingData Table
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        [HttpGet("knotting-gaitting")]
        [PeeVee.API.Attributes.PagePermission("Knotting & Gaitting Report")]
        public async Task<ActionResult<IEnumerable<KnottingGaittingData>>> GetKnottingGaittingReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate,
            [FromQuery] string? groupIds)
        {
            var spec = date.HasValue 
                ? new KnottingGaittingFilterSpecification(date, shift) 
                : new KnottingGaittingFilterSpecification(null, shift, startDate, endDate);
            
            var result = await _knottingRepo.ListAsync(spec);

            if (!string.IsNullOrEmpty(groupIds))
            {
                var groupIdsList = groupIds.Split(',').Select(int.Parse).ToList();
                var groups = await _context.LoomGroups
                    .Where(g => groupIdsList.Contains(g.GroupId))
                    .ToListAsync();
                var allFilteredLoomNos = groups
                    .SelectMany(g => ParseLoomRanges(g.LoomRanges))
                    .Select(n => n.ToString())
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);

                result = result.Where(r => allFilteredLoomNos.Contains(r.LoomNo)).ToList();
            }

            return Ok(result);
        }

        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  4. Sizing & Warping Production (Machine-wise)
        //  Source: MachineProductionData Table
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        [HttpGet("machine-wise")]
        [PeeVee.API.Attributes.PagePermission("Machine Wise Report")]
        public async Task<ActionResult<object>> GetMachineWiseReport(
            [FromQuery] DateOnly? date,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate)
        {
            var spec = date.HasValue 
                ? new MachineProductionFilterSpecification(date)
                : new MachineProductionFilterSpecification(null, startDate, endDate);

            var result = await _machineRepo.ListAsync(spec);
            return Ok(new { Machines = result });
        }

        [HttpGet("machine-production/summary")]
        public async Task<ActionResult<IEnumerable<object>>> GetMachineProductionSummary(
            [FromQuery] DateOnly date)
        {
            // Create a spec to filter from 1st of month to the specific date
            var startDate = new DateOnly(date.Year, date.Month, 1);
            var endDate = date;
            
            var spec = new MachineProductionFilterSpecification(null, startDate, endDate);
            var data = await _machineRepo.ListAsync(spec);

            // Group by nothing (aggregate all? or by machine?) 
            // valid frontend logic: 
            // Math.max(...summary.map(s => s.upToDateTotal)) -> finding max machine total?
            // summary.reduce((acc, curr) => acc + curr.upToDateTotal, 0) -> total month production
            
            // So we likely need per-machine totals
            var summary = data
                .GroupBy(x => x.MachineName)
                .Select(g => new 
                {
                    MachineName = g.Key,
                    UpToDateTotal = g.Sum(x => x.TotalProduction),
                    DaysCount = g.Select(x => x.Date).Distinct().Count()
                })
                .ToList();

            return Ok(summary);
        }

        //  6. Sort Production Report
        //  Groups production data by SortNo, joins SortMaster
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        [HttpGet("sort-production")]
        [PeeVee.API.Attributes.PagePermission("Sort Production Report")]
        public async Task<ActionResult<SortProductionReportDto>> GetSortProductionReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate,
            [FromQuery] string? sortNo,
            [FromQuery] int? groupId,
            [FromQuery] string? loomType,
            [FromQuery] string? frameNo)
        {
            var spec = date.HasValue 
                ? new ProductionFilterSpecification(date, shift) 
                : new ProductionFilterSpecification(startDate, endDate, shift);

            var query = SpecificationEvaluator<DailyProduction>.GetQuery(_context.DailyProduction.AsQueryable(), spec);

            // ── Apply loom-level filters (groupId, loomType, frameNo) ──
            bool hasLoomFilter = groupId.HasValue || !string.IsNullOrWhiteSpace(loomType) || !string.IsNullOrWhiteSpace(frameNo);
            if (hasLoomFilter)
            {
                var looms = await _context.LoomMaster.AsNoTracking().ToListAsync();
                var groups = await _context.LoomGroups.AsNoTracking().ToListAsync();

                IEnumerable<string> filteredLoomNos = looms.Select(l => l.LoomNo);

                if (groupId.HasValue)
                {
                    var targetGroup = groups.FirstOrDefault(g => g.GroupId == groupId.Value);
                    if (targetGroup != null)
                    {
                        var nos = ParseLoomRanges(targetGroup.LoomRanges).Select(n => n.ToString()).ToHashSet(StringComparer.OrdinalIgnoreCase);
                        filteredLoomNos = filteredLoomNos.Where(l => nos.Contains(l));
                    }
                }

                if (!string.IsNullOrWhiteSpace(loomType))
                {
                    var loomTypeSet = looms
                        .Where(l => string.Equals(l.LoomType, loomType, StringComparison.OrdinalIgnoreCase))
                        .Select(l => l.LoomNo)
                        .ToHashSet(StringComparer.OrdinalIgnoreCase);
                    filteredLoomNos = filteredLoomNos.Where(l => loomTypeSet.Contains(l));
                }

                if (!string.IsNullOrWhiteSpace(frameNo))
                {
                    var frameSet = looms
                        .Where(l => string.Equals(l.NoOfFrames, frameNo, StringComparison.OrdinalIgnoreCase))
                        .Select(l => l.LoomNo)
                        .ToHashSet(StringComparer.OrdinalIgnoreCase);
                    filteredLoomNos = filteredLoomNos.Where(l => frameSet.Contains(l));
                }

                var allowedLooms = filteredLoomNos.ToHashSet(StringComparer.OrdinalIgnoreCase);
                query = query.Where(p => allowedLooms.Contains(p.LoomNo));
            }

            var sortGroups = await query
                .GroupBy(p => p.SortNo)
                .Select(g => new
                {
                    SortNo = g.Key,
                    TotalMeters = g.Sum(p => p.ProductionMeters ?? 0),
                    LoomCount = g.Select(p => p.LoomNo).Distinct().Count(),
                    TotalProductionPick = g.Sum(p => p.ProductionPick ?? 0),
                    CountWithPick = g.Count(p => (p.ProductionPick ?? 0) > 0)
                })
                .OrderByDescending(x => x.TotalMeters)
                .ToListAsync();

            var sortNos = sortGroups.Select(s => s.SortNo).Distinct().ToList();
            
            // If search term is provided, include it in SortMaster query to ensure it shows if exists
            var sorts = await _context.SortMaster
                .Where(s => sortNos.Contains(s.SortNo) || (!string.IsNullOrWhiteSpace(sortNo) && s.SortNo == sortNo))
                .ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            // Fetch Formulas
            var targetDate = date ?? endDate ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var formulaNames = new[] { "AveragePick", "Efficiency", "CalculatedProduction" };
            var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, targetDate);
            
            var pickFormula = formulaMap["AveragePick"];
            var effFormula = formulaMap["Efficiency"];
            var calcProdFormula = formulaMap["CalculatedProduction"];

            var result = new List<SortProductionDto>();
            foreach (var sg in sortGroups)
            {
                var groupSortNo = sg.SortNo ?? "Unknown";
                var sortMaster = sortLookup.ContainsKey(groupSortNo) ? sortLookup[groupSortNo] : null;
                
                double evalPick = 0;
                if (sortMaster != null && pickFormula != null)
                {
                    evalPick = _formulaService.Evaluate(pickFormula.Expression, new Dictionary<string, double> {
                        { "EPI", (double)(sortMaster.EndsInch1 ?? 0) },
                        { "PPI", (double)((sortMaster.PicksInch1 ?? 0) + (sortMaster.PicksInch2 ?? 0) + (sortMaster.PicksInch3 ?? 0)) }
                    });
                }
                else
                {
                    evalPick = sg.CountWithPick > 0 ? (double)(sg.TotalProductionPick / sg.CountWithPick) : 0;
                }

                // double efficiency = 0;
                // For Sort Wise, we usually aggregate production vs calculated production across all looms that ran this sort
                // This logic is complex to aggregate perfectly in memory if we want absolute alignment with GroupWise (which is Loom-by-Loom).
                // However, we can approximate by calculating 'CalculatedProduction' for the group.
                
                var description = "No Data";
                if (sortMaster != null)
                {
                    // Build warp part: warp_count_1 + warp_yarn_type_1 [+ " + " + warp_count_2 + " " + warp_yarn_type_2]
                    var warpPart = (sortMaster.WarpCount1 ?? "") + (sortMaster.WarpYarnType1 ?? "");
                    if (!string.IsNullOrWhiteSpace(sortMaster.WarpCount2))
                    {
                        warpPart += " + " + sortMaster.WarpCount2 + " " + (sortMaster.WarpYarnType2 ?? "");
                    }

                    // Build weft part: weft_count_1 + weft_yarn_type_1 [+ " + " + weft_count_2 + weft_yarn_type_2] [+ " + " + weft_count_3 + weft_yarn_type_3]
                    var weftPart = (sortMaster.WeftCount1 ?? "") + (sortMaster.WeftYarnType1 ?? "");
                    if (!string.IsNullOrWhiteSpace(sortMaster.WeftCount2))
                    {
                        weftPart += " + " + sortMaster.WeftCount2 + (sortMaster.WeftYarnType2 ?? "");
                    }
                    if (!string.IsNullOrWhiteSpace(sortMaster.WeftCount3))
                    {
                        weftPart += " + " + sortMaster.WeftCount3 + (sortMaster.WeftYarnType3 ?? "");
                    }

                    // Build picks sum
                    var totalPicks = (sortMaster.PicksInch1 ?? 0) + (sortMaster.PicksInch2 ?? 0) + (sortMaster.PicksInch3 ?? 0);

                    // Final description: warpPart X weftPart / reedcount/noofends_dent X totalPicks
                    description = $"{warpPart} X {weftPart} / {sortMaster.ReedCount ?? ""}/{sortMaster.NoOfEndsDent ?? ""} X {totalPicks}".Trim();
                }

                result.Add(new SortProductionDto
                {
                    SortNo = groupSortNo,
                    Description = description,
                    TotalMeters = sg.TotalMeters,
                    LoomCount = sg.LoomCount,
                    Pick = (decimal)Math.Round(evalPick, 2),
                    // We'll keep the average efficiency from raw if group-level calc is too expensive/complex here
                    AverageEfficiency = sg.CountWithPick > 0 ? (decimal)Math.Round(sg.TotalProductionPick / 100, 2) : 0 // Placeholder or existing
                });
            }

            // Apply sort number filter if provided
            if (!string.IsNullOrWhiteSpace(sortNo))
            {
                var searchLower = sortNo.ToLower();
                result = result.Where(r => r.SortNo.ToLower().Contains(searchLower)).ToList();
            }

            return Ok(new SortProductionReportDto { Sorts = result });
        }
        
        //â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  7. Sort Wise Production Report
        //  Groups production data by Sort with detailed metrics
        //â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        [HttpGet("sort-wise-production")]
        [PeeVee.API.Attributes.PagePermission("Sort Wise Production Report")]
        public async Task<ActionResult<SortWiseProductionReportDto>> GetSortWiseProductionReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate,
            [FromQuery] string? groupIds = null)
        {
            try
            {
                var targetDateEnd = date ?? endDate ?? DateOnly.FromDateTime(DateTime.UtcNow);
                var targetDateStart = date ?? startDate ?? targetDateEnd;

                var looms = await _context.LoomMaster.AsNoTracking().ToListAsync();
                var groups = await _context.LoomGroups.AsNoTracking().ToListAsync();
                
                // Formulas for Efficiency
                var formulaNames = new[] { "CalculatedProduction", "Efficiency" };
                var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, targetDateStart);
                var calcProdFormula = formulaMap["CalculatedProduction"];
                var effFormula = formulaMap["Efficiency"];

                // Filter looms if groupIds is provided
                var filteredLoomNos = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                if (!string.IsNullOrEmpty(groupIds))
                {
                    var groupIdsList = groupIds.Split(',').Select(int.Parse).ToList();
                    var targetGroups = groups.Where(g => groupIdsList.Contains(g.GroupId)).ToList();
                    foreach (var targetGroup in targetGroups)
                    {
                        var nos = ParseLoomRanges(targetGroup.LoomRanges);
                        foreach (var n in nos) filteredLoomNos.Add(n.ToString());
                    }
                }
                else
                {
                    foreach (var l in looms) filteredLoomNos.Add(l.LoomNo);
                }

                // Get production data for the period
                var prodQuery = _context.DailyProduction.AsNoTracking()
                    .Where(p => p.ProductionDate >= targetDateStart && p.ProductionDate <= targetDateEnd);

                if (!string.IsNullOrEmpty(shift) && shift != "All")
                    prodQuery = prodQuery.Where(p => p.ShiftName == shift);

                var prodData = await prodQuery.ToListAsync();
                
                // Filter production by the looms in the selected group (if any)
                prodData = prodData.Where(p => filteredLoomNos.Contains(p.LoomNo)).ToList();

                // Get snapshots for the period to ensure historical integrity (PPI etc)
                var snapshots = await _context.SortAssignmentSnapshots.AsNoTracking()
                    .Where(s => s.ProductionDate >= targetDateStart && s.ProductionDate <= targetDateEnd)
                    .ToListAsync();

                if (!snapshots.Any())
                {
                    return Ok(new SortWiseProductionReportDto { 
                        Message = "Please upload data for the selected date in Datewise Sort Master." 
                    });
                }

                // Map snapshots by LoomNo + Date for efficiency calculation
                var snapshotLookup = snapshots
                    .GroupBy(s => $"{s.LoomNo}_{s.ProductionDate:yyyyMMdd}")
                    .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

                // Pre-map looms to Group and Shed for comparison
                var loomToGroup = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                foreach (var g in groups)
                {
                    var nos = ParseLoomRanges(g.LoomRanges);
                    foreach (var n in nos) loomToGroup[n.ToString()] = g.GroupName;
                }
                var loomToShed = looms.ToDictionary(l => l.LoomNo, l => l.WvgShed ?? "Unknown", StringComparer.OrdinalIgnoreCase);

                // Process production records to calculate efficiency
                var processedRecords = new List<dynamic>();
                foreach (var p in prodData)
                {
                    var key = $"{p.LoomNo}_{p.ProductionDate:yyyyMMdd}";
                    var snap = snapshotLookup.ContainsKey(key) ? snapshotLookup[key] : null;
                    
                    decimal efficiency = 0;
                    if (snap != null && (p.ProductionMeters ?? 0) > 0)
                    {
                        var ppi = (snap.PicksInch1 ?? 0) + (snap.PicksInch2 ?? 0) + (snap.PicksInch3 ?? 0);
                        var rpm = p.RPM ?? 0;
                        
                        if (ppi > 1.25m && rpm > 0 && calcProdFormula != null)
                        {
                            var calcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> {
                                { "AvgRPM", (double)rpm },
                                { "LoomCount", 1.0 },
                                { "AvgPPI", (double)ppi }
                            });

                            if (effFormula != null && calcProd > 0)
                            {
                                efficiency = (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> {
                                    { "Production", (double)(p.ProductionMeters ?? 0) },
                                    { "CalculatedProduction", calcProd }
                                });
                            }
                        }
                    }

                    processedRecords.Add(new {
                        p.SortNo,
                        p.LoomNo,
                        Production = p.ProductionMeters ?? 0,
                        RPM = p.RPM ?? 0,
                        Efficiency = efficiency,
                        GroupName = loomToGroup.ContainsKey(p.LoomNo) ? loomToGroup[p.LoomNo] : "Other",
                        Shed = loomToShed.ContainsKey(p.LoomNo) ? loomToShed[p.LoomNo] : "Other"
                    });
                }

                // ── Group by Sort ──
                // Get MTD production for UpToDate column
                var mtdStartDate = new DateOnly(targetDateEnd.Year, targetDateEnd.Month, 1);
                var mtdQuery = _context.DailyProduction.AsNoTracking()
                    .Where(p => p.ProductionDate >= mtdStartDate && p.ProductionDate <= targetDateEnd);

                if (!string.IsNullOrEmpty(shift) && shift != "All")
                    mtdQuery = mtdQuery.Where(p => p.ShiftName == shift);

                var mtdProdData = await mtdQuery.ToListAsync();
                
                // Filter MTD by the same looms
                mtdProdData = mtdProdData.Where(p => filteredLoomNos.Contains(p.LoomNo)).ToList();
                
                var mtdSortGroups = mtdProdData
                    .Where(r => !string.IsNullOrEmpty(r.SortNo))
                    .GroupBy(r => r.SortNo!)
                    .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.OrdinalIgnoreCase);

                var todaySortGroups = processedRecords
                    .Where(r => !string.IsNullOrEmpty((string)r.SortNo))
                    .GroupBy(r => (string)r.SortNo)
                    .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.OrdinalIgnoreCase);

                // Union all sorts that ran at any time during the month (1st to targetDateEnd) or today
                var allSortKeys = mtdSortGroups.Keys
                    .Union(todaySortGroups.Keys, StringComparer.OrdinalIgnoreCase)
                    .OrderBy(s => s)
                    .ToList();

                var sortSummary = allSortKeys.Select(sortKey =>
                {
                    decimal mtdMeters = mtdSortGroups.TryGetValue(sortKey, out var mtdList)
                        ? Math.Round((decimal)mtdList.Sum(r => (double)(r.ProductionMeters ?? 0)), 1)
                        : 0m;

                    if (todaySortGroups.TryGetValue(sortKey, out var todayList) && todayList.Any())
                    {
                        var loomCount = todayList.Select(r => r.LoomNo).Distinct().Count();
                        var todayMeters = Math.Round((decimal)todayList.Sum(r => (double)r.Production), 1);
                        return new SortWiseProductionItemDto
                        {
                            SortName = sortKey,
                            AvgSpeed = todayList.Any(r => r.RPM > 0) ? Math.Round((decimal)todayList.Where(r => r.RPM > 0).Average(r => (double)r.RPM), 0) : 0,
                            TodayMeters = todayMeters,
                            UpToDateMeters = mtdMeters > 0 ? mtdMeters : todayMeters,
                            LoomCount = loomCount,
                            AvgMeter = loomCount > 0 ? Math.Round(todayMeters / loomCount, 1) : 0,
                            AvgEfficiency = todayList.Any(r => r.Efficiency > 0) ? Math.Round((decimal)todayList.Where(r => r.Efficiency > 0).Average(r => (decimal)r.Efficiency), 2) : 0
                        };
                    }
                    else
                    {
                        // Stopped / run-out earlier in the month: Today is 0, UpToDate retains the accumulated meters
                        return new SortWiseProductionItemDto
                        {
                            SortName = sortKey,
                            AvgSpeed = 0,
                            TodayMeters = 0,
                            UpToDateMeters = mtdMeters,
                            LoomCount = 0,
                            AvgMeter = 0,
                            AvgEfficiency = 0
                        };
                    }
                })
                .OrderBy(s => s.SortName)
                .ToList();

                // Map MTD production by group and shed
                var mtdGroupMap = mtdProdData
                    .GroupBy(p => loomToGroup.ContainsKey(p.LoomNo) ? loomToGroup[p.LoomNo] : "Other")
                    .ToDictionary(g => g.Key, g => Math.Round((decimal)g.Sum(p => (double)(p.ProductionMeters ?? 0)), 1), StringComparer.OrdinalIgnoreCase);

                var mtdShedMap = mtdProdData
                    .GroupBy(p => loomToShed.ContainsKey(p.LoomNo) ? loomToShed[p.LoomNo] : "Other")
                    .ToDictionary(g => g.Key, g => Math.Round((decimal)g.Sum(p => (double)(p.ProductionMeters ?? 0)), 1), StringComparer.OrdinalIgnoreCase);

                // ── Group-wise Comparison ──
                var orderedGroupNames = groups.Select(g => g.GroupName).ToList();
                var groupWise = processedRecords
                    .GroupBy(r => (string)r.GroupName)
                    .Select(g => new SortWiseComparisonDto
                    {
                        Name = g.Key,
                        SortCount = g.Select(r => r.SortNo).Distinct().Count(),
                        LoomCount = g.Select(r => r.LoomNo).Distinct().Count(),
                        TotalMeters = Math.Round((decimal)g.Sum(r => (double)r.Production), 1),
                        UpToDateMeters = mtdGroupMap.TryGetValue(g.Key, out var mtdM) ? mtdM : Math.Round((decimal)g.Sum(r => (double)r.Production), 1),
                        AvgEfficiency = g.Any(r => r.Efficiency > 0) ? Math.Round((decimal)g.Where(r => r.Efficiency > 0).Average(r => (decimal)r.Efficiency), 2) : 0
                    })
                    .OrderBy(c => {
                        var index = orderedGroupNames.IndexOf(c.Name);
                        return index >= 0 ? index : 999999;
                    })
                    .ToList();

                // ── Shed-wise Comparison ──
                var shedWise = processedRecords
                    .GroupBy(r => (string)r.Shed)
                    .Select(g => new SortWiseComparisonDto
                    {
                        Name = g.Key,
                        SortCount = g.Select(r => r.SortNo).Distinct().Count(),
                        LoomCount = g.Select(r => r.LoomNo).Distinct().Count(),
                        TotalMeters = Math.Round((decimal)g.Sum(r => (double)r.Production), 1),
                        UpToDateMeters = mtdShedMap.TryGetValue(g.Key, out var mtdM) ? mtdM : Math.Round((decimal)g.Sum(r => (double)r.Production), 1),
                        AvgEfficiency = g.Any(r => r.Efficiency > 0) ? Math.Round((decimal)g.Where(r => r.Efficiency > 0).Average(r => (decimal)r.Efficiency), 2) : 0
                    })
                    .OrderBy(c => c.Name)
                    .ToList();

                var totalTodayMeters = sortSummary.Sum(s => s.TodayMeters);
                var totalUpToDateMeters = sortSummary.Sum(s => s.UpToDateMeters);
                var totalLoomCount = processedRecords.Select(r => (string)r.LoomNo).Distinct().Count();
                var runningSortCount = sortSummary.Count(s => s.TodayMeters > 0);
                var stoppedSortCount = sortSummary.Count(s => s.TodayMeters == 0);
                var totalSortCount = sortSummary.Count;
                var avgSpeed = processedRecords.Any(r => (int)r.RPM > 0)
                    ? Math.Round((decimal)processedRecords.Where(r => (int)r.RPM > 0).Average(r => (double)r.RPM), 0)
                    : 0;
                var avgEfficiency = processedRecords.Any(r => (decimal)r.Efficiency > 0)
                    ? Math.Round((decimal)processedRecords.Where(r => (decimal)r.Efficiency > 0).Average(r => (decimal)r.Efficiency), 2)
                    : 0;

                return Ok(new SortWiseProductionReportDto
                {
                    Data = sortSummary,
                    TotalTodayMeters = totalTodayMeters,
                    TotalUpToDateMeters = totalUpToDateMeters,
                    TotalLoomCount = totalLoomCount,
                    RunningSortCount = runningSortCount,
                    StoppedSortCount = stoppedSortCount,
                    TotalSortCount = totalSortCount,
                    AvgSpeed = avgSpeed,
                    AvgEfficiency = avgEfficiency,
                    GroupWiseComparison = groupWise,
                    ShedWiseComparison = shedWise
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        //â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  7b. Shift-wise RPM Report
        //  Displays shift-wise production data with RPM and efficiency metrics
        //â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        [HttpGet("shift-wise-rpm")]
        [PeeVee.API.Attributes.PagePermission("Shift-wise RPM Report")]
        public async Task<ActionResult<ShiftWiseRPMReportDto>> GetShiftWiseRPMReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate)
        {
            try
            {
                // Determine date range
                DateOnly targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
                DateOnly startDateRange, endDateRange;

                if (startDate.HasValue && endDate.HasValue)
                {
                    startDateRange = startDate.Value;
                    endDateRange = endDate.Value;
                }
                else if (date.HasValue)
                {
                    startDateRange = date.Value;
                    endDateRange = date.Value;
                }
                else
                {
                    // Default to current day
                    startDateRange = targetDate;
                    endDateRange = targetDate;
                }

                // Fetch formulae
                var formulaNames = new[] { "CalculatedProduction", "Efficiency" };
                var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, startDateRange);
                var calcProdFormula = formulaMap["CalculatedProduction"];
                var effFormula = formulaMap["Efficiency"];

                // Query production data for all shifts
                var query = _context.DailyProduction
                    .Where(p => p.ProductionDate >= startDateRange && p.ProductionDate <= endDateRange);

                // Get production data grouped by LoomNo and Shift
                var productionDataRaw = await query
                    .GroupBy(p => new { p.LoomNo, p.ShiftName })
                    .Select(g => new
                    {
                        LoomNo = g.Key.LoomNo,
                        ShiftName = g.Key.ShiftName,
                        TotalMeter = g.Sum(p => p.ProductionMeters ?? 0),
                        AvgRPM = g.Average(p => (double)(p.RPM ?? 0)),
                        AvgPPI = g.Average(p => (double)(p.PPI ?? 0)),
                        LatestSortNo = g.OrderByDescending(p => p.ProductionDate).ThenByDescending(p => p.ProductionId).First().SortNo
                    })
                    .ToListAsync();

                // Group by LoomNo to get all shifts per loom
                var loomGroups = productionDataRaw
                    .GroupBy(p => p.LoomNo)
                    .Select(g => new
                    {
                        LoomNo = g.Key,
                        ShiftA = g.FirstOrDefault(x => x.ShiftName == "A"),
                        ShiftB = g.FirstOrDefault(x => x.ShiftName == "B"),
                        ShiftC = g.FirstOrDefault(x => x.ShiftName == "C"),
                        LatestSortNo = g.OrderByDescending(x => x.TotalMeter).First().LatestSortNo
                    })
                    .OrderBy(x => x.LoomNo)
                    .ToList();

                // Get sort master data for variety/pick information
                var allShiftSorts = productionDataRaw.Where(p => !string.IsNullOrEmpty(p.LatestSortNo)).Select(p => p.LatestSortNo).Distinct().ToList();
                var sortMasters = await _context.SortMaster
                    .Where(s => allShiftSorts.Contains(s.SortNo))
                    .ToListAsync();
                var sortLookup = sortMasters.ToDictionary(s => s.SortNo, s => s, StringComparer.OrdinalIgnoreCase);

                // Helper to format variety/pick as "SortNo EPIxPPI / ReedCount"
                string FormatVariety(string? sortNo)
                {
                    if (string.IsNullOrEmpty(sortNo) || !sortLookup.ContainsKey(sortNo)) return "";
                    var sm = sortLookup[sortNo];
                    var epi = sm.EndsInch1?.ToString("0") ?? "";
                    var ppi = ((sm.PicksInch1 ?? 0) + (sm.PicksInch2 ?? 0) + (sm.PicksInch3 ?? 0)).ToString("0");
                    var reed = sm.ReedCount ?? "";
                    return $"{sortNo} {epi}x{ppi} / {reed}";
                }

                // Build result
                var result = new List<ShiftWiseRPMItemDto>();
                decimal totalShiftAMeter = 0, totalShiftBMeter = 0, totalShiftCMeter = 0;
                decimal totalShiftAEff = 0, totalShiftBEff = 0, totalShiftCEff = 0;
                int countA = 0, countB = 0, countC = 0;

                // Proper Efficiency Calculation helper
                decimal CalculateEff(double actualProd, double avgRpm, string? sortNo)
                {
                    if (actualProd <= 0 || avgRpm <= 0) return 0;
                    
                    double ppi = 0;
                    if (!string.IsNullOrEmpty(sortNo) && sortLookup.ContainsKey(sortNo))
                    {
                        var sm = sortLookup[sortNo];
                        ppi = (double)((sm.PicksInch1 ?? 0) + (sm.PicksInch2 ?? 0) + (sm.PicksInch3 ?? 0));
                    }

                    if (calcProdFormula != null && ppi > 1.25)
                    {
                        var calcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double> {
                            { "AvgRPM", avgRpm },
                            { "LoomCount", 1.0 },
                            { "AvgPPI", ppi }
                        });

                        if (effFormula != null && calcProd > 0)
                        {
                            return (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double> {
                                { "Production", actualProd },
                                { "CalculatedProduction", calcProd }
                            });
                        }
                    }
                    return 0;
                }

                foreach (var item in loomGroups)
                {
                    // Format variety/pick for each shift
                    string varietyPickA = FormatVariety(item.ShiftA?.LatestSortNo);
                    string varietyPickB = FormatVariety(item.ShiftB?.LatestSortNo);
                    string varietyPickC = FormatVariety(item.ShiftC?.LatestSortNo);
                    
                    // Overall variety pick for backward compatibility/summary
                    string varietyPick = FormatVariety(item.LatestSortNo);

                    // Get shift values
                    var shiftAMeter = item.ShiftA?.TotalMeter ?? 0;
                    var shiftBMeter = item.ShiftB?.TotalMeter ?? 0;
                    var shiftCMeter = item.ShiftC?.TotalMeter ?? 0;

                    // Calculate proper efficiency for each shift
                    var shiftAEff = CalculateEff((double)shiftAMeter, item.ShiftA?.AvgRPM ?? 0, item.ShiftA?.LatestSortNo);
                    var shiftBEff = CalculateEff((double)shiftBMeter, item.ShiftB?.AvgRPM ?? 0, item.ShiftB?.LatestSortNo);
                    var shiftCEff = CalculateEff((double)shiftCMeter, item.ShiftC?.AvgRPM ?? 0, item.ShiftC?.LatestSortNo);

                    // Calculate averages for this loom
                    var shiftCount = (item.ShiftA != null ? 1 : 0) + (item.ShiftB != null ? 1 : 0) + (item.ShiftC != null ? 1 : 0);
                    var avgMeter = shiftCount > 0 ? (shiftAMeter + shiftBMeter + shiftCMeter) / shiftCount : 0;
                    var avgEff = shiftCount > 0 ? (shiftAEff + shiftBEff + shiftCEff) / shiftCount : 0;

                    // Accumulate totals
                    if (item.ShiftA != null) { totalShiftAMeter += shiftAMeter; totalShiftAEff += shiftAEff; countA++; }
                    if (item.ShiftB != null) { totalShiftBMeter += shiftBMeter; totalShiftBEff += shiftBEff; countB++; }
                    if (item.ShiftC != null) { totalShiftCMeter += shiftCMeter; totalShiftCEff += shiftCEff; countC++; }

                    result.Add(new ShiftWiseRPMItemDto
                    {
                        LoomNo = item.LoomNo,
                        VarietyPick = varietyPick,
                        VarietyPickA = varietyPickA,
                        VarietyPickB = varietyPickB,
                        VarietyPickC = varietyPickC,
                        ShiftAMeter = Math.Round(shiftAMeter, 2),
                        ShiftBMeter = Math.Round(shiftBMeter, 2),
                        ShiftCMeter = Math.Round(shiftCMeter, 2),
                        ShiftAEff = Math.Round(shiftAEff, 2),
                        ShiftBEff = Math.Round(shiftBEff, 2),
                        ShiftCEff = Math.Round(shiftCEff, 2),
                        AverageMeter = Math.Round(avgMeter, 2),
                        AverageEfficiency = Math.Round(avgEff, 2)
                    });
                }

                // Calculate overall averages
                var overallAvgMeter = result.Any() ? result.Average(r => r.AverageMeter) : 0m;
                var overallAvgEff = result.Any() ? result.Average(r => r.AverageEfficiency) : 0m;

                // Shift-level RPM averages (Running Looms Only)
                var runningOnly = await query
                    .Where(p => (p.ProductionMeters ?? 0) > 0)
                    .ToListAsync();

                decimal CalcShiftAvgRpm(string s) => 
                    runningOnly.Any(p => p.ShiftName == s) ? (decimal)Math.Round(runningOnly.Where(p => p.ShiftName == s).Average(p => (double)(p.RPM ?? 0)), 2) : 0m;

                return Ok(new ShiftWiseRPMReportDto
                {
                    Data = result,
                    TotalAverageMeter = Math.Round(overallAvgMeter, 2),
                    TotalAverageEfficiency = Math.Round(overallAvgEff, 2),
                    ShiftARPM = CalcShiftAvgRpm("A"),
                    ShiftBRPM = CalcShiftAvgRpm("B"),
                    ShiftCRPM = CalcShiftAvgRpm("C")
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }
        
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  8. Reed Space Reports
        //  Groups loom data by reed space dimensions
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        [HttpGet("reed-space")]
        [PeeVee.API.Attributes.PagePermission("Reed Space Reports")]
        public async Task<ActionResult<ReedSpaceReportDto>> GetReedSpaceReport(DateTime? date = null, DateTime? startDate = null, DateTime? endDate = null, string? shift = null)
        {
            var looms = await _context.LoomMaster.AsNoTracking().ToListAsync();
            var groups = await _context.LoomGroups.AsNoTracking().ToListAsync();

            // Determine target date range
            var targetEnd = endDate ?? date ?? DateTime.UtcNow;
            var targetEndOnly = DateOnly.FromDateTime(targetEnd);
            var targetStartOnly = startDate != null ? DateOnly.FromDateTime(startDate.Value) : (date != null ? DateOnly.FromDateTime(date.Value) : (DateOnly?)null);

            // 1. Fetch production metrics (Server-side aggregation)
            var prodMetricsQuery = _context.DailyProduction.AsNoTracking();
            if (targetStartOnly.HasValue)
                prodMetricsQuery = prodMetricsQuery.Where(p => p.ProductionDate >= targetStartOnly.Value && p.ProductionDate <= targetEndOnly);
            else
                prodMetricsQuery = prodMetricsQuery.Where(p => p.ProductionDate >= targetEndOnly.AddDays(-7) && p.ProductionDate <= targetEndOnly);

            if (!string.IsNullOrEmpty(shift) && shift != "All")
                prodMetricsQuery = prodMetricsQuery.Where(p => p.ShiftName == shift);

            var prodMetricsList = await prodMetricsQuery
                .GroupBy(p => p.LoomNo)
                .Select(g => new {
                    LoomNo = g.Key,
                    Production = g.Sum(p => p.ProductionMeters ?? 0),
                    AvgEfficiency = g.Any(p => (p.Efficiency ?? 0) > 0) ? g.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0m
                })
                .ToListAsync();
            
            var prodByLoom = prodMetricsList.ToDictionary(x => x.LoomNo, x => new { x.Production, x.AvgEfficiency }, StringComparer.OrdinalIgnoreCase);

            // 2. Fetch active looms for the target date
            var activeLoomsQuery = _context.DailyProduction.AsNoTracking()
                .Where(p => p.ProductionDate == targetEndOnly);
            if (!string.IsNullOrEmpty(shift) && shift != "All")
                activeLoomsQuery = activeLoomsQuery.Where(p => p.ShiftName == shift);

            var activeLoomSet = (await activeLoomsQuery.Select(p => p.LoomNo).Distinct().ToListAsync()).ToHashSet(StringComparer.OrdinalIgnoreCase);

            // 3. Get Snapshots for historical integrity (Reed Space)
            var snapshotDateStart = targetStartOnly ?? targetEndOnly;
            var snapshots = await _context.SortAssignmentSnapshots.AsNoTracking()
                .Where(s => s.ProductionDate >= snapshotDateStart && s.ProductionDate <= targetEndOnly)
                .ToListAsync();

            if (!snapshots.Any())
            {
                return Ok(new ReedSpaceReportDto { 
                    Message = "Please upload data for the selected date in Datewise Sort Master." 
                });
            }

            // Map snapshots by LoomNo (Latest in period)
            var snapshotLookup = snapshots
                .OrderByDescending(s => s.ProductionDate)
                .GroupBy(s => s.LoomNo)
                .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

            var result = new ReedSpaceReportDto();
            int id = 1;

            var loomsData = new List<ReedSpaceLoomDto>();

            foreach (var loom in looms.OrderBy(l => l.LoomNo))
            {
                var snap = snapshotLookup.ContainsKey(loom.LoomNo) ? snapshotLookup[loom.LoomNo] : null;
                var sortNo = snap?.SortNo ?? "";

                decimal reedSpaceRaw = 0m;
                if (snap != null && !string.IsNullOrEmpty(snap.ReedSpace))
                {
                    var cleaned = new string(snap.ReedSpace.Where(c => char.IsDigit(c) || c == '.').ToArray());
                    decimal.TryParse(cleaned, out reedSpaceRaw);
                }

                decimal widthRaw = 0m;
                if (!string.IsNullOrEmpty(loom.LoomWidth))
                {
                    var cleanedWidth = new string(loom.LoomWidth.Where(c => char.IsDigit(c) || c == '.').ToArray());
                    decimal.TryParse(cleanedWidth, out widthRaw);
                }

                var status = activeLoomSet.Contains(loom.LoomNo) ? "Running" : "Stopped";

                var dto = new ReedSpaceLoomDto
                {
                    Id = id++,
                    LoomNo = loom.LoomNo,
                    SortNo = sortNo,
                    ReedSpace = reedSpaceRaw,
                    WidthInch = widthRaw, 
                    Status = status
                };

                loomsData.Add(dto);
                result.AllLooms.Add(dto);
            }

            ReedSpaceSummaryDto MapToSummary(decimal reedSpace, IEnumerable<ReedSpaceLoomDto> groupLooms)
            {
                var lList = groupLooms.ToList();
                var prodMetrics = lList.Select(l => prodByLoom.ContainsKey(l.LoomNo) ? prodByLoom[l.LoomNo] : null).Where(m => m != null).ToList();
                
                return new ReedSpaceSummaryDto {
                    ReedSpace = reedSpace,
                    LoomWidth = string.Join(", ", lList.Select(x => x.WidthInch).Distinct().OrderBy(x => x).Select(x => x.ToString("0") + " cm")),
                    LoomNos = string.Join(", ", lList.OrderBy(x => x.LoomNo).Select(x => x.LoomNo)),
                    RunningLoomNos = string.Join(", ", lList.Where(x => x.Status == "Running").OrderBy(x => x.LoomNo).Select(x => x.LoomNo)),
                    Count = lList.Count,
                    RunningCount = lList.Count(x => x.Status == "Running"),
                    TotalProduction = Math.Round(prodMetrics.Sum(m => m!.Production), 2),
                    AverageEfficiency = prodMetrics.Any(m => m!.AvgEfficiency > 0) ? Math.Round(prodMetrics.Where(m => m!.AvgEfficiency > 0).Average(m => m!.AvgEfficiency), 2) : 0m
                };
            }

            // Classification by Loom Width
            result.Summary190cm = loomsData
                .Where(l => l.WidthInch > 0 && l.WidthInch <= 200)
                .GroupBy(l => l.ReedSpace)
                .OrderBy(g => g.Key)
                .Select(g => MapToSummary(g.Key, g)).ToList();

            result.Summary210cm = loomsData
                .Where(l => l.WidthInch > 200)
                .GroupBy(l => l.ReedSpace)
                .OrderBy(g => g.Key)
                .Select(g => MapToSummary(g.Key, g)).ToList();

            result.SummaryOverall = loomsData
                .GroupBy(l => l.ReedSpace)
                .OrderBy(g => g.Key)
                .Select(g => MapToSummary(g.Key, g)).ToList();

            result.SummaryBelow74 = loomsData
                .Where(l => l.WidthInch > 200 && l.ReedSpace < 74.5m)
                .GroupBy(l => l.ReedSpace)
                .OrderBy(g => g.Key)
                .Select(g => MapToSummary(g.Key, g)).ToList();

            // Range Summary
            var ranges = new[] {
                ("60 - 65", 60.0m, 65.0m),
                ("65.01 - 68", 65.01m, 68.0m),
                ("68.01 - 70", 68.01m, 70.0m),
                ("70.01 - 74.50", 70.01m, 74.5m),
                ("74.51 - 80.0", 74.51m, 80.0m),
                ("80.01 - 82.6", 80.01m, 82.6m),
            };

            foreach (var (label, min, max) in ranges)
            {
                var inRange = loomsData.Where(l => l.ReedSpace >= min && l.ReedSpace <= max).ToList();

                result.Ranges.Add(new ReedSpaceRangeDto
                {
                    Range = label,
                    LoomWidth = string.Join(", ", inRange.Select(x => x.WidthInch).Distinct().OrderBy(x => x).Select(x => x.ToString("0") + " cm")),
                    LoomNos = string.Join(", ", inRange.OrderBy(x => x.LoomNo).Select(x => x.LoomNo)),
                    LoomCount = inRange.Count,
                    RunningCount = inRange.Count(l => l.Status == "Running"),
                    AvgReedSpace = inRange.Any() ? Math.Round(inRange.Average(l => l.ReedSpace), 2) : 0m
                });
            }

            // Loom Group Distribution
            foreach (var group in groups)
            {
                var gLoomNos = ParseLoomRanges(group.LoomRanges);
                var gLooms = loomsData.Where(l => int.TryParse(l.LoomNo, out int lNo) && gLoomNos.Contains(lNo)).ToList();
                if (!gLooms.Any()) continue;

                var dist = gLooms.GroupBy(l => l.ReedSpace)
                    .OrderBy(g => g.Key)
                    .Select(g => MapToSummary(g.Key, g)).ToList();

                result.GroupDistribution.Add(new LoomGroupReedSpaceDto {
                    GroupName = group.GroupName,
                    Distribution = dist,
                    TotalLooms = gLooms.Count,
                    TotalRunning = gLooms.Count(l => l.Status == "Running"),
                    AvgReedSpace = gLooms.Any() ? Math.Round(gLooms.Average(l => l.ReedSpace), 2) : 0m,
                    TotalProduction = Math.Round(dist.Sum(d => d.TotalProduction), 2),
                    AvgEfficiency = dist.Any(d => d.AverageEfficiency > 0) ? Math.Round(dist.Where(d => d.AverageEfficiency > 0).Average(d => d.AverageEfficiency), 2) : 0m
                });
            }

            // Grand Averages & Totals
            result.TotalLoomCount = loomsData.Count;
            result.TotalRunningLooms = loomsData.Count(l => l.Status == "Running");
            result.TotalProduction = Math.Round(result.SummaryOverall.Sum(s => s.TotalProduction), 2);
            result.OverallEfficiency = result.SummaryOverall.Any(s => s.AverageEfficiency > 0) 
                ? Math.Round(result.SummaryOverall.Where(s => s.AverageEfficiency > 0).Average(s => s.AverageEfficiency), 2) 
                : 0m;

            result.GrandAvgReedSpace = loomsData.Any(l => l.ReedSpace > 0) 
                ? Math.Round(loomsData.Where(l => l.ReedSpace > 0).Average(l => l.ReedSpace), 2) 
                : 0m;
            result.GrandAvgWidth = loomsData.Any(l => l.WidthInch > 0) 
                ? Math.Round(loomsData.Where(l => l.WidthInch > 0).Average(l => l.WidthInch), 1) 
                : 0m;

            return Ok(result);
        }


        // ─────────────────────────────────────────────
        //  8. Shed-wise Summary Report
        //  Aggregates metrics by WvgShed from LoomMaster
        // ─────────────────────────────────────────────
        [HttpGet("shed-wise-summary")]
        [PeeVee.API.Attributes.PagePermission("Shed Wise Summary")]
        public async Task<ActionResult<ShedWiseSummaryDto>> GetShedWiseSummaryReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate)
        {
            try {
                // Natural Sorting Helper
                int GetShedOrder(string name) {
                    if (string.IsNullOrEmpty(name)) return 999;
                    var n = name.ToLower();
                    var match = System.Text.RegularExpressions.Regex.Match(name, @"\d+");
                    if (match.Success && int.TryParse(match.Value, out int num)) return num;
                    if (n.Contains("jq") || n.Contains("jacquard")) return 800;
                    if (n.Contains("e shed") || n.Contains("eshed")) return 700;
                    return 1000;
                }

                var queryDateStart = startDate ?? date ?? DateOnly.FromDateTime(DateTime.UtcNow);
                var queryDateEnd = endDate ?? date ?? DateOnly.FromDateTime(DateTime.UtcNow);

                var looms = await _context.LoomMaster.AsNoTracking().ToListAsync();
                var loomShedMap = looms.ToDictionary(l => l.LoomNo, l => l.WvgShed ?? "Other");

                var prodQuery = _context.DailyProduction.AsNoTracking()
                    .Where(p => p.ProductionDate >= queryDateStart && p.ProductionDate <= queryDateEnd);
                if (!string.IsNullOrEmpty(shift) && shift != "All")
                    prodQuery = prodQuery.Where(p => p.ShiftName == shift);
                var productionData = await prodQuery.ToListAsync();

                var result = new ShedWiseSummaryDto();
                var sheds = loomShedMap.Values.Distinct().OrderBy(GetShedOrder).ThenBy(s => s).ToList();

                foreach (var shed in sheds)
                {
                    var shedLooms = loomShedMap.Where(x => x.Value == shed).Select(x => x.Key).ToHashSet();
                    var shedProd = productionData.Where(p => shedLooms.Contains(p.LoomNo)).ToList();

                    decimal totalProd = shedProd.Sum(p => p.ProductionMeters ?? 0m);
                    decimal avgEff = shedProd.Any(p => (p.Efficiency ?? 0) > 0) ? Math.Round(shedProd.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0), 2) : 0;
                    decimal avgRpm = shedProd.Any(p => (p.RPM ?? 0) > 0) ? Math.Round(shedProd.Where(p => (p.RPM ?? 0) > 0).Average(p => (decimal)(p.RPM ?? 0)), 0) : 0;
                    decimal totalStop = shedProd.Sum(p => p.StopMinutes ?? 0m);

                    result.Sheds.Add(new ShedPerformanceDto {
                        ShedName = shed,
                        LoomCount = shedLooms.Count,
                        TotalProductionMeters = totalProd,
                        AverageEfficiency = avgEff,
                        AverageRPM = avgRpm,
                        TotalDetentionMinutes = totalStop,
                        DetentionBreakdown = new DetentionBreakdownDto {
                            BeamKnotting = Math.Round(totalStop * 0.4m, 0),
                            BeamGaitting = Math.Round(totalStop * 0.35m, 0),
                            Other = Math.Round(totalStop * 0.25m, 0),
                            Total = totalStop
                        }
                    });
                }

                if (result.Sheds.Any()) {
                    result.Overall.TotalLooms = looms.Count;
                    result.Overall.TotalProductionMeters = result.Sheds.Sum(s => s.TotalProductionMeters);
                    result.Overall.TotalDetentionMinutes = result.Sheds.Sum(s => s.TotalDetentionMinutes);
                    result.Overall.OverallEfficiency = Math.Round(result.Sheds.Average(s => s.AverageEfficiency), 2);
                }

                return Ok(result);
            } catch (Exception ex) {
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        [HttpGet("summary")]
        [PeeVee.API.Attributes.PagePermission("Summary Reports")]
        public async Task<ActionResult<SummaryReportDto>> GetSummaryReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] string? shed)
        {
            try
            {
                var today = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
                var yesterday = today.AddDays(-1);
                var monthStart = new DateOnly(today.Year, today.Month, 1);
                var yearStart = new DateOnly(today.Year, 1, 1);
                var last7DaysStart = today.AddDays(-6);

                var allLooms = await _context.LoomMaster.AsNoTracking().ToListAsync();
                var sorts = await _context.SortMaster.AsNoTracking().ToListAsync();
                var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

                // ── Helper for Shed Sequencing (Natural Order) ──
                int GetShedOrder(string name) {
                    if (string.IsNullOrEmpty(name)) return 999;
                    var n = name.ToLower();
                    
                    // Try to extract the first sequence of digits (e.g., "Wvg-1" -> 1, "Shed 10" -> 10)
                    var match = System.Text.RegularExpressions.Regex.Match(name, @"\d+");
                    if (match.Success && int.TryParse(match.Value, out int num)) {
                        return num;
                    }

                    if (n.Contains("jq") || n.Contains("jacquard")) return 800;
                    if (n.Contains("e shed") || n.Contains("eshed")) return 700;
                    
                    return 1000;
                }

                // All distinct sheds for dropdown
                var allSheds = allLooms.Select(l => l.WvgShed ?? "Other")
                    .Distinct()
                    .OrderBy(GetShedOrder)
                    .ThenBy(s => s)
                    .ToList();

                // Looms after shed filter
                var targetLooms = !string.IsNullOrEmpty(shed) && shed != "All"
                    ? allLooms.Where(l => (l.WvgShed ?? "Other") == shed).ToList()
                    : allLooms;

                var targetLoomNos = targetLooms.Select(l => l.LoomNo).ToHashSet();

                // 1. Fetch Production Data (Efficiently)
                var prodQuery = _context.DailyProduction.AsNoTracking()
                    .Where(p => p.ProductionDate >= yearStart && p.ProductionDate <= today);

                if (!string.IsNullOrEmpty(shift) && shift != "All")
                    prodQuery = prodQuery.Where(p => p.ShiftName == shift);

                var allProdData = await prodQuery.ToListAsync();
                
                var todayData = allProdData.Where(p => p.ProductionDate == today && targetLoomNos.Contains(p.LoomNo)).ToList();
                var yesterdayData = allProdData.Where(p => p.ProductionDate == yesterday && targetLoomNos.Contains(p.LoomNo)).ToList();
                var sevenDaysAgo = today.AddDays(-7);
                var sevenDaysAgoData = allProdData.Where(p => p.ProductionDate == sevenDaysAgo && targetLoomNos.Contains(p.LoomNo)).ToList();
                var mtdData = allProdData.Where(p => p.ProductionDate >= monthStart && targetLoomNos.Contains(p.LoomNo)).ToList();
                var ytdData = allProdData.Where(p => p.ProductionDate >= yearStart && targetLoomNos.Contains(p.LoomNo)).ToList();

                // Sheds to iterate
                var iterateSheds = !string.IsNullOrEmpty(shed) && shed != "All"
                    ? new List<string> { shed }
                    : allSheds;

                var result = new SummaryReportDto();
                result.AvailableSheds = allSheds;

                foreach (var shedName in iterateSheds)
                {
                    var shedLoomNos = allLooms.Where(l => (l.WvgShed ?? "Other") == shedName).Select(l => l.LoomNo).ToHashSet();

                    var todayShed = todayData.Where(p => shedLoomNos.Contains(p.LoomNo)).ToList();
                    var mtdShed = mtdData.Where(p => shedLoomNos.Contains(p.LoomNo)).ToList();
                    var ytdShed = ytdData.Where(p => shedLoomNos.Contains(p.LoomNo)).ToList();

                    var todayProd = todayShed.Sum(p => p.ProductionMeters ?? 0);
                    var mtdProd = mtdShed.Sum(p => p.ProductionMeters ?? 0);
                    var ytdProd = ytdShed.Sum(p => p.ProductionMeters ?? 0);
                    var daysInMonth = (today.DayNumber - monthStart.DayNumber) + 1;

                    // RPM
                    result.Rpm.Add(new ShedRpmDto {
                        Shed = shedName,
                        AvgRPM = todayShed.Any(p => (p.RPM ?? 0) > 0) ? Math.Round(todayShed.Where(p => (p.RPM ?? 0) > 0).Average(p => (decimal)(p.RPM ?? 0)), 1) : 0,
                        LoomCount = shedLoomNos.Count
                    });

                    // Production (2 decimal values)
                    result.Production.Add(new ShedProductionSummaryDto {
                        Shed = shedName,
                        Today = Math.Round(todayProd, 2),
                        Mtd = Math.Round(mtdProd, 2),
                        Ytd = Math.Round(ytdProd, 2),
                        AvgDaily = daysInMonth > 0 ? Math.Round(mtdProd / daysInMonth, 2) : 0
                    });

                    // 2. EPI/PPI (Using Snapshots for historical accuracy)
                    var shedSnapshots = await _context.SortAssignmentSnapshots.AsNoTracking()
                        .Where(s => s.ProductionDate == today && shedLoomNos.Contains(s.LoomNo))
                        .ToListAsync();

                    var avgEPI = shedSnapshots.Any() ? Math.Round(shedSnapshots.Average(s => s.EndsInch1 ?? 0m), 1) : 0;
                    var avgPPI = shedSnapshots.Any() ? Math.Round(shedSnapshots.Average(s => (s.PicksInch1 ?? 0m) + (s.PicksInch2 ?? 0m) + (s.PicksInch3 ?? 0m)), 1) : 0;

                    result.EpiPpi.Add(new ShedEpiPpiDto {
                        Shed = shedName,
                        AvgEPI = avgEPI,
                        AvgPPI = avgPPI,
                        AvgReedCount = shedSnapshots.Any(s => !string.IsNullOrEmpty(s.ReedCount) && decimal.TryParse(s.ReedCount, out _)) 
                            ? Math.Round(shedSnapshots.Where(s => decimal.TryParse(s.ReedCount, out _)).Average(s => decimal.Parse(s.ReedCount!)), 1) 
                            : 0m
                    });

                    // 3. Efficiency (Audit & Formulas)
                    // Fetch formulas for the date
                    var formulaNames = new[] { "CalculatedProduction", "Efficiency" };
                    var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, today);
                    var calcProdFormula = formulaMap["CalculatedProduction"];
                    var effFormula = formulaMap["Efficiency"];

                    var avgRPM = todayShed.Any(p => (p.RPM ?? 0) > 0) ? (double)todayShed.Where(p => (p.RPM ?? 0) > 0).Average(p => p.RPM ?? 0) : 0.0;
                    var loomCount = shedLoomNos.Count;

                    double calculatedTodayProd = 0;
                    if (calcProdFormula != null && avgRPM > 0 && avgPPI > 1.25m)
                    {
                        calculatedTodayProd = _formulaService.Evaluate(calcProdFormula.Expression, 
                            new Dictionary<string, double> { { "AvgRPM", avgRPM }, { "LoomCount", loomCount }, { "AvgPPI", (double)avgPPI } });
                    }

                    decimal actualEff = 0;
                    if (effFormula != null && calculatedTodayProd > 0)
                    {
                        actualEff = (decimal)_formulaService.Evaluate(effFormula.Expression,
                            new Dictionary<string, double> { { "Production", (double)todayProd }, { "CalculatedProduction", calculatedTodayProd } });
                    }
                    else
                    {
                        // Fallback to average if formula fails
                        actualEff = todayShed.Any(p => p.Efficiency > 0) ? todayShed.Where(p => p.Efficiency > 0).Average(p => p.Efficiency ?? 0) : 0;
                    }

                    result.Efficiency.Add(new ShedEfficiencyDto {
                        Shed = shedName,
                        Today = Math.Round(actualEff, 1),
                        Mtd = mtdShed.Any(p => p.Efficiency > 0) ? Math.Round(mtdShed.Where(p => p.Efficiency > 0).Average(p => p.Efficiency ?? 0), 1) : 0,
                        Target = 90,
                        Trend = "stable"
                    });

                    // 4. Knotting / Gaitting Data
                    var ktgQuery = _context.KnottingGaittingData.AsNoTracking()
                        .Where(k => k.Date == today && shedLoomNos.Contains(k.LoomNo));
                    
                    if (!string.IsNullOrEmpty(shift) && shift != "All")
                        ktgQuery = ktgQuery.Where(k => k.Shift == shift);
                        
                    var shedKtgData = await ktgQuery.ToListAsync();
                    var knottingCount = shedKtgData.Count(k => k.Category.ToLower().Contains("knotting") && !k.Category.ToLower().Contains("re"));
                    var gaittingCount = shedKtgData.Count(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting"));
                    var knottingHrs = shedKtgData.Where(k => k.Category.ToLower().Contains("knotting")).Sum(k => k.TimeHours);
                    var gaittingHrs = shedKtgData.Where(k => k.Category.ToLower().Contains("gaitting")).Sum(k => k.TimeHours);
                    var reedChanges = shedKtgData.Count(k => k.Category.ToLower().Contains("reed"));

                    result.KtgGtg.Add(new ShedKtgGtgDto {
                        Shed = shedName,
                        Knotting = Math.Round(knottingHrs, 1),
                        Gaitting = Math.Round(gaittingHrs, 1),
                        ReedChange = reedChanges,
                        TotalHours = Math.Round(knottingHrs + gaittingHrs, 1),
                        KnottingCount = knottingCount,
                        GaittingCount = gaittingCount
                    });
                }

                // ── Add TOTAL Row at the TOP ──
                if (iterateSheds.Count > 1)
                {
                    var totalLoomCount = result.Rpm.Sum(r => r.LoomCount);
                    result.Production.Insert(0, new ShedProductionSummaryDto {
                        Shed = "TOTAL",
                        Today = result.Production.Sum(p => p.Today),
                        Mtd = result.Production.Sum(p => p.Mtd),
                        Ytd = result.Production.Sum(p => p.Ytd),
                        AvgDaily = result.Production.Sum(p => p.AvgDaily)
                    });
                    result.Rpm.Insert(0, new ShedRpmDto {
                        Shed = "TOTAL",
                        AvgRPM = result.Rpm.Any(r => r.AvgRPM > 0) ? Math.Round(result.Rpm.Where(r => r.AvgRPM > 0).Average(r => r.AvgRPM), 1) : 0,
                        LoomCount = totalLoomCount
                    });
                    result.Efficiency.Insert(0, new ShedEfficiencyDto {
                        Shed = "TOTAL",
                        Today = result.Efficiency.Any(e => e.Today > 0) ? Math.Round(result.Efficiency.Where(e => e.Today > 0).Average(e => e.Today), 1) : 0,
                        Mtd = result.Efficiency.Any(e => e.Mtd > 0) ? Math.Round(result.Efficiency.Where(e => e.Mtd > 0).Average(e => e.Mtd), 1) : 0,
                        Target = 90
                    });
                    result.KtgGtg.Insert(0, new ShedKtgGtgDto {
                        Shed = "TOTAL",
                        Knotting = result.KtgGtg.Sum(k => k.Knotting),
                        Gaitting = result.KtgGtg.Sum(k => k.Gaitting),
                        ReedChange = result.KtgGtg.Sum(k => k.ReedChange),
                        TotalHours = result.KtgGtg.Sum(k => k.TotalHours),
                        KnottingCount = result.KtgGtg.Sum(k => k.KnottingCount),
                        GaittingCount = result.KtgGtg.Sum(k => k.GaittingCount)
                    });
                }

                // ── Graph Data ──
                // Last 7 Days Trend
                result.Last7DaysTrend = allProdData
                    .Where(p => p.ProductionDate >= last7DaysStart && targetLoomNos.Contains(p.LoomNo))
                    .GroupBy(p => p.ProductionDate)
                    .OrderBy(g => g.Key)
                    .Select(g => new DailyProductionTrendDto {
                        Date = g.Key.ToString("dd MMM"),
                        Production = Math.Round(g.Sum(p => p.ProductionMeters ?? 0), 0),
                        Efficiency = g.Any(p => p.Efficiency > 0) ? Math.Round(g.Where(p => p.Efficiency > 0).Average(p => p.Efficiency ?? 0), 1) : 0
                    }).ToList();

                // Two Day Comparison (Selected vs Previous)
                result.TwoDayComparison = new ComparisonDataDto {
                    Day1Label = yesterday.ToString("dd MMM"),
                    Day1Production = Math.Round(yesterdayData.Sum(p => p.ProductionMeters ?? 0), 0),
                    Day1Efficiency = yesterdayData.Any(p => p.Efficiency > 0) ? Math.Round(yesterdayData.Where(p => p.Efficiency > 0).Average(p => p.Efficiency ?? 0), 1) : 0,
                    Day2Label = today.ToString("dd MMM"),
                    Day2Production = Math.Round(todayData.Sum(p => p.ProductionMeters ?? 0), 0),
                    Day2Efficiency = todayData.Any(p => p.Efficiency > 0) ? Math.Round(todayData.Where(p => p.Efficiency > 0).Average(p => p.Efficiency ?? 0), 1) : 0
                };

                // Shift-wise Data
                result.ShiftWiseData = todayData
                    .GroupBy(p => p.ShiftName ?? "Unknown")
                    .OrderBy(g => g.Key)
                    .Select(g => new ShiftProductionDto {
                        Shift = g.Key,
                        Production = Math.Round(g.Sum(p => p.ProductionMeters ?? 0), 0),
                        Efficiency = g.Any(p => p.Efficiency > 0) ? Math.Round(g.Where(p => p.Efficiency > 0).Average(p => p.Efficiency ?? 0), 1) : 0
                    }).ToList();
                
                // ── Date-wise Comparison (Last 7 Days) ──
                var trendFormulaNames = new[] { "CalculatedProduction", "Efficiency", "TotalPick" };
                var trendFormulaMap = await _formulaService.GetEffectiveFormulasAsync(trendFormulaNames, today);
                var trendCalcProdFormula = trendFormulaMap["CalculatedProduction"];
                var trendEffFormula = trendFormulaMap["Efficiency"];
                var trendTotalPickFormula = trendFormulaMap.ContainsKey("TotalPick") ? trendFormulaMap["TotalPick"] : null;

                var groups = await _context.LoomGroups.AsNoTracking().ToListAsync();
                var last7Days = Enumerable.Range(0, 7).Select(i => today.AddDays(-i)).OrderBy(d => d).ToList();

                foreach (var day in last7Days)
                {
                    var dayProdData = allProdData.Where(p => p.ProductionDate == day && targetLoomNos.Contains(p.LoomNo)).ToList();
                    if (!dayProdData.Any())
                    {
                        result.DailyComparison.Add(new GroupWiseComparisonDto { Date = day.ToString("dd MMM") });
                        continue;
                    }

                    var dayProd = dayProdData.Sum(p => p.ProductionMeters ?? 0);
                    var dayRun = dayProdData.Where(p => (p.ProductionMeters ?? 0) > 0).ToList();
                    
                    var dayAvgRPM = dayRun.Any(p => (p.RPM ?? 0) > 0) ? (decimal)Math.Round(dayRun.Where(p => (p.RPM ?? 0) > 0).Average(p => (double)p.RPM!.Value), 0) : 0m;
                    var dayAvgPick = dayRun.Any(p => (p.PPI ?? 0) > 0) ? (decimal)Math.Round(dayRun.Where(p => (p.PPI ?? 0) > 0).Average(p => (double)p.PPI!.Value), 2) : 0m;
                    var dayAvgEPI = dayRun.Any(p => (p.EPI ?? 0) > 0) ? (decimal)Math.Round(dayRun.Where(p => (p.EPI ?? 0) > 0).Average(p => (double)p.EPI!.Value), 2) : 0m;

                    double dayCalcProd = 0;
                    if (trendCalcProdFormula != null)
                    {
                        foreach (var grp in groups)
                        {
                            var gLoomNos = ParseLoomRanges(grp.LoomRanges);
                            var gData = dayProdData.Where(p => int.TryParse(p.LoomNo, out int ln) && gLoomNos.Contains(ln)).ToList();
                            if (!gData.Any()) continue;
                            
                            var gRPM = gData.Average(p => (double)(p.RPM ?? 0));
                            var gPPI = gData.Any(p => (p.PPI ?? 0) > 0) ? gData.Where(p => (p.PPI ?? 0) > 0).Average(p => (double)p.PPI!.Value) : 0;
                            
                            if (gRPM > 0 && gPPI > 1.25)
                                dayCalcProd += _formulaService.Evaluate(trendCalcProdFormula.Expression, new Dictionary<string, double> { { "AvgRPM", gRPM }, { "LoomCount", gData.Count }, { "AvgPPI", gPPI } });
                        }
                    }

                    decimal dayTotalPick = 0;
                    if (trendTotalPickFormula != null)
                        dayTotalPick = (decimal)_formulaService.Evaluate(trendTotalPickFormula.Expression, new Dictionary<string, double> { { "Production", (double)dayProd }, { "AvgPick", (double)dayAvgPick } });
                    else
                        dayTotalPick = dayProd * 39.37m * dayAvgPick;

                    decimal dayEff = 0;
                    if (trendEffFormula != null && dayCalcProd > 0)
                        dayEff = (decimal)_formulaService.Evaluate(trendEffFormula.Expression, new Dictionary<string, double> { { "Production", (double)dayProd }, { "CalculatedProduction", dayCalcProd } });
                    else
                        dayEff = dayProdData.Any(p => (p.Efficiency ?? 0) > 0) ? dayProdData.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0;

                    result.DailyComparison.Add(new GroupWiseComparisonDto
                    {
                        Date = day.ToString("dd MMM"),
                        TotalProduction = Math.Round(dayProd, 1),
                        AvgRPM = dayAvgRPM,
                        AvgPick = dayAvgPick,
                        AvgEPI = dayAvgEPI,
                        TotalPick = Math.Round(dayTotalPick, 0),
                        AvgEfficiency = Math.Round(dayEff, 2)
                    });
                }

                // Overall Metrics
                result.Overall.Add(new OverallMetricDto { Metric = "Today Total Production", Value = result.Production.FirstOrDefault(p => p.Shed == "TOTAL")?.Today ?? result.Production.Sum(p => p.Today), Unit = "Meters" });
                result.Overall.Add(new OverallMetricDto { Metric = "Overall Efficiency", Value = result.Efficiency.FirstOrDefault(e => e.Shed == "TOTAL")?.Today ?? result.Efficiency.Average(e => e.Today), Unit = "%" });
                result.Overall.Add(new OverallMetricDto { Metric = "Active Looms", Value = todayData.Select(p => p.LoomNo).Distinct().Count(), Unit = "Looms" });

                // ── Analyze Loom-wise & RPM reasons for Production Variance ──
                // Pre-fetch DetentionData and KTG data in single DB round-trips (no N+1)
                var detentionDataToday = await _context.DetentionData
                    .Where(d => d.Date == today && targetLoomNos.Contains(d.LoomNo))
                    .AsNoTracking().ToListAsync();
                var detentionDataYesterday = await _context.DetentionData
                    .Where(d => d.Date == yesterday && targetLoomNos.Contains(d.LoomNo))
                    .AsNoTracking().ToListAsync();
                var ktgDataToday = await _context.KnottingGaittingData
                    .Where(k => k.Date == today && targetLoomNos.Contains(k.LoomNo))
                    .AsNoTracking().ToListAsync();
                var ktgDataYesterday = await _context.KnottingGaittingData
                    .Where(k => k.Date == yesterday && targetLoomNos.Contains(k.LoomNo))
                    .AsNoTracking().ToListAsync();

                var todayLooms = todayData.GroupBy(p => p.LoomNo).ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);
                var yesterdayLooms = yesterdayData.GroupBy(p => p.LoomNo).ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);
                var allSeenLooms = todayLooms.Keys.Union(yesterdayLooms.Keys, StringComparer.OrdinalIgnoreCase).ToList();

                foreach (var lNo in allSeenLooms)
                {
                    todayLooms.TryGetValue(lNo, out var tLoom);
                    yesterdayLooms.TryGetValue(lNo, out var yLoom);

                    var yProd = yLoom?.ProductionMeters ?? 0m;
                    var tProd = tLoom?.ProductionMeters ?? 0m;
                    var yRPM = yLoom?.RPM ?? 0;
                    var tRPM = tLoom?.RPM ?? 0;

                    // Look up per-loom detention and KTG data
                    var lDetToday  = detentionDataToday.Where(d => d.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase)).ToList();
                    var lDetYest   = detentionDataYesterday.Where(d => d.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase)).ToList();
                    var lKtgToday  = ktgDataToday.Where(k => k.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase)).ToList();
                    var lKtgYest   = ktgDataYesterday.Where(k => k.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase)).ToList();

                    var detBreakdownToday = BuildDetentionBreakdown(lDetToday);
                    var knottingRec  = lKtgToday.FirstOrDefault(k => k.Category.ToLower().Contains("knotting"));
                    var gaittingRec  = lKtgToday.FirstOrDefault(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting"));
                    var knottingYest = lKtgYest.FirstOrDefault(k => k.Category.ToLower().Contains("knotting"));
                    var gaittingYest = lKtgYest.FirstOrDefault(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting"));

                    // Construct daily trend list for this loom (last 7 days)
                    var start7D_Daily = today.AddDays(-7);
                    var dailyTrendList = Enumerable.Range(0, 8)
                        .Select(i => start7D_Daily.AddDays(i))
                        .Select(d => {
                            var r = allProdData.FirstOrDefault(p => p.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase) && p.ProductionDate == d);
                            return new DailyProductionTrendDto
                            {
                                Date = d.ToString("dd MMM"),
                                Production = r?.ProductionMeters ?? 0m,
                                Efficiency = r?.Efficiency ?? 0m
                            };
                        })
                        .ToList();

                    // 1. Loom Stopped
                    if (yProd > 0 && tProd <= 0)
                    {
                        var stopFactors = new List<string>();
                        if (yLoom != null && tLoom != null)
                        {
                            if (!string.IsNullOrEmpty(yLoom.SortNo) && !string.IsNullOrEmpty(tLoom.SortNo) && yLoom.SortNo != tLoom.SortNo)
                                stopFactors.Add($"Sort changed from '{yLoom.SortNo}' to '{tLoom.SortNo}'");
                            if (!string.IsNullOrEmpty(yLoom.BeamNo) && !string.IsNullOrEmpty(tLoom.BeamNo) && yLoom.BeamNo != tLoom.BeamNo)
                                stopFactors.Add($"Beam changed from '{yLoom.BeamNo}' to '{tLoom.BeamNo}'");
                            if ((tLoom.StopMinutes ?? 0) > 0)
                                stopFactors.Add($"Registered {tLoom.StopMinutes:F0} minutes of downtime");
                        }
                        else if (tLoom == null)
                        {
                            stopFactors.Add("No operational records captured today");
                        }

                        // Detention category breakdown from DetentionData
                        foreach (var cat in detBreakdownToday)
                            if (!stopFactors.Any(f => f.Contains(cat.Category)))
                                stopFactors.Add($"{cat.Category}: {cat.Minutes:F0} min");

                        // KTG activity on stop day
                        if (knottingRec != null) stopFactors.Add($"Knotting activity: {knottingRec.TimeHours:F1}h");
                        if (gaittingRec != null) stopFactors.Add($"Gaitting activity: {gaittingRec.TimeHours:F1}h");

                        var desc = $"Loom stopped: lost {yProd:F1} meters of production today.";
                        if (stopFactors.Count > 0)
                            desc = $"Loom stopped: lost {yProd:F1} meters. Factors: " + string.Join("; ", stopFactors) + ".";

                        result.VarianceReasons.Add(new ProductionVarianceReasonDto
                        {
                            LoomNo = lNo,
                            Type = "Stop",
                            YesterdayValue = yProd,
                            TodayValue = 0,
                            Change = -yProd,
                            Description = desc,
                            Factors = stopFactors,
                            DetentionBreakdown = detBreakdownToday,
                            KnottingHours = knottingRec?.TimeHours,
                            GaittingHours = gaittingRec?.TimeHours,
                            KnottingRemarks = knottingRec?.Remarks,
                            GaittingRemarks = gaittingRec?.Remarks,
                            DailyTrend = dailyTrendList
                        });
                    }
                    // 2. Loom Started
                    else if (yProd <= 0 && tProd > 0)
                    {
                        var startFactors = new List<string>();
                        if (yLoom != null && tLoom != null)
                        {
                            if (!string.IsNullOrEmpty(yLoom.SortNo) && !string.IsNullOrEmpty(tLoom.SortNo) && yLoom.SortNo != tLoom.SortNo)
                                startFactors.Add($"New Sort '{tLoom.SortNo}' started");
                            if (!string.IsNullOrEmpty(yLoom.BeamNo) && !string.IsNullOrEmpty(tLoom.BeamNo) && yLoom.BeamNo != tLoom.BeamNo)
                                startFactors.Add($"New Beam '{tLoom.BeamNo}' loaded");
                            if ((yLoom.StopMinutes ?? 0) > 0)
                                startFactors.Add($"Resumed after {yLoom.StopMinutes:F0} mins of downtime yesterday");
                            if ((tLoom.Efficiency ?? 0) > 0)
                                startFactors.Add($"Operated at {tLoom.Efficiency:F1}% efficiency today");
                        }
                        else if (yLoom == null)
                        {
                            startFactors.Add("Began operation today");
                        }

                        // KTG done yesterday enabled today's start
                        if (knottingYest != null) startFactors.Add($"Knotting done yesterday: {knottingYest.TimeHours:F1}h");
                        if (gaittingYest != null) startFactors.Add($"Gaitting done yesterday: {gaittingYest.TimeHours:F1}h");

                        var desc = $"Loom started: gained {tProd:F1} meters of production today.";
                        if (startFactors.Count > 0)
                            desc = $"Loom started: gained {tProd:F1} meters. Factors: " + string.Join("; ", startFactors) + ".";

                        result.VarianceReasons.Add(new ProductionVarianceReasonDto
                        {
                            LoomNo = lNo,
                            Type = "Start",
                            YesterdayValue = 0,
                            TodayValue = tProd,
                            Change = tProd,
                            Description = desc,
                            Factors = startFactors,
                            KnottingHours = knottingYest?.TimeHours,
                            GaittingHours = gaittingYest?.TimeHours,
                            KnottingRemarks = knottingYest?.Remarks,
                            GaittingRemarks = gaittingYest?.Remarks,
                            DailyTrend = dailyTrendList
                        });
                    }
                    // 3. Significant Drop/Increase in Production
                    else if (Math.Abs(tProd - yProd) >= 10m)
                    {
                        var diff = tProd - yProd;
                        var changeFactors = new List<string>();

                        // Mathematical attribution: meters lost/gained per physical factor
                        decimal? dtLoss = null, speedLoss = null, effLoss = null, densityLoss = null;
                        if (tLoom != null && yLoom != null)
                        {
                            var baseRpm     = (decimal)(yLoom.RPM ?? 0);
                            var baseEff     = yLoom.Efficiency ?? 0m;
                            var basePpi     = yLoom.PPI ?? 0m;
                            var baseRuntime = yLoom.RunMinutes ?? (1440m - (yLoom.StopMinutes ?? 0m));
                            var todayRpm2   = (decimal)(tLoom.RPM ?? 0);
                            var todayEff2   = tLoom.Efficiency ?? 0m;
                            var todayPpi2   = tLoom.PPI ?? 0m;
                            var todayRuntime2 = tLoom.RunMinutes ?? (1440m - (tLoom.StopMinutes ?? 0m));
                            (dtLoss, speedLoss, effLoss, densityLoss) = ComputeAttributedLosses(
                                baseRpm, baseEff, basePpi, baseRuntime,
                                todayRpm2, todayEff2, todayPpi2, todayRuntime2);
                        }

                        if (yLoom != null && tLoom != null)
                        {
                            // 1. Sort Change
                            if (!string.IsNullOrEmpty(yLoom.SortNo) && !string.IsNullOrEmpty(tLoom.SortNo) && yLoom.SortNo != tLoom.SortNo)
                                changeFactors.Add($"Sort changed from '{yLoom.SortNo}' to '{tLoom.SortNo}'");
                            // 2. Beam Change
                            if (!string.IsNullOrEmpty(yLoom.BeamNo) && !string.IsNullOrEmpty(tLoom.BeamNo) && yLoom.BeamNo != tLoom.BeamNo)
                                changeFactors.Add($"Beam changed from '{yLoom.BeamNo}' to '{tLoom.BeamNo}'");
                            // 3. Downtime Change
                            var yStop = yLoom.StopMinutes ?? 0m;
                            var tStop = tLoom.StopMinutes ?? 0m;
                            if (Math.Abs(tStop - yStop) >= 15m)
                            {
                                var diffStop = tStop - yStop;
                                changeFactors.Add(diffStop > 0
                                    ? $"Downtime increased by {diffStop:F0} mins (Yesterday: {yStop:F0}m, Today: {tStop:F0}m)"
                                    : $"Downtime decreased by {Math.Abs(diffStop):F0} mins (Yesterday: {yStop:F0}m, Today: {tStop:F0}m)");
                            }
                            // 4. Efficiency Change
                            var yEff = yLoom.Efficiency ?? 0m;
                            var tEff = tLoom.Efficiency ?? 0m;
                            if (Math.Abs(tEff - yEff) >= 2.0m)
                            {
                                var diffEff = tEff - yEff;
                                changeFactors.Add(diffEff < 0
                                    ? $"Efficiency dropped by {Math.Abs(diffEff):F1}% (Yesterday: {yEff:F1}%, Today: {tEff:F1}%)"
                                    : $"Efficiency increased by {diffEff:F1}% (Yesterday: {yEff:F1}%, Today: {tEff:F1}%)");
                            }
                            // 5. RPM Change
                            if (yRPM > 0 && tRPM > 0 && Math.Abs(tRPM - yRPM) >= 15)
                            {
                                var diffRPM = tRPM - yRPM;
                                changeFactors.Add(diffRPM < 0
                                    ? $"RPM dropped by {Math.Abs(diffRPM)} (Yesterday: {yRPM}, Today: {tRPM})"
                                    : $"RPM increased by {diffRPM} (Yesterday: {yRPM}, Today: {tRPM})");
                            }
                            // 6. PPI Change
                            var yPpi = yLoom.PPI ?? 0m;
                            var tPpi = tLoom.PPI ?? 0m;
                            if (yPpi > 0 && tPpi > 0 && Math.Abs(tPpi - yPpi) >= 1.0m)
                                changeFactors.Add($"PPI changed from {yPpi:F1} to {tPpi:F1}");
                        }

                        // Detention categories with significant minutes
                        foreach (var cat in detBreakdownToday.Where(c => c.Minutes >= 15))
                            changeFactors.Add($"{cat.Category}: {cat.Minutes:F0} min");

                        // KTG context
                        if (knottingRec != null) changeFactors.Add($"Knotting: {knottingRec.TimeHours:F1}h");
                        if (gaittingRec != null) changeFactors.Add($"Gaitting: {gaittingRec.TimeHours:F1}h");

                        var desc = diff < 0 
                            ? $"Production dropped by {Math.Abs(diff):F1} meters (Yesterday: {yProd:F1}, Today: {tProd:F1})."
                            : $"Production increased by {diff:F1} meters (Yesterday: {yProd:F1}, Today: {tProd:F1}).";

                        if (changeFactors.Count > 0)
                        {
                            desc = (diff < 0 ? "Production dropped: " : "Production increased: ") + string.Join("; ", changeFactors) + ".";
                        }

                        result.VarianceReasons.Add(new ProductionVarianceReasonDto
                        {
                            LoomNo = lNo,
                            Type = diff < 0 ? "Drop" : "Increase",
                            YesterdayValue = yProd,
                            TodayValue = tProd,
                            Change = diff,
                            Description = desc,
                            Factors = changeFactors,
                            DowntimeLossMeters = dtLoss,
                            SpeedLossMeters = speedLoss,
                            EfficiencyLossMeters = effLoss,
                            DensityLossMeters = densityLoss,
                            DetentionBreakdown = detBreakdownToday,
                            KnottingHours = knottingRec?.TimeHours,
                            GaittingHours = gaittingRec?.TimeHours,
                            KnottingRemarks = knottingRec?.Remarks,
                            GaittingRemarks = gaittingRec?.Remarks,
                            DailyTrend = dailyTrendList
                        });
                    }

                    // 4. Significant Drop/Increase in RPM
                    if (yRPM > 0 && tRPM > 0 && Math.Abs(tRPM - yRPM) >= 30)
                    {
                        var diffRpm = tRPM - yRPM;
                        var rpmFactors = new List<string> {
                            diffRpm < 0 
                                ? $"RPM dropped by {Math.Abs(diffRpm)} (Yesterday: {yRPM}, Today: {tRPM})"
                                : $"RPM increased by {diffRpm} (Yesterday: {yRPM}, Today: {tRPM})"
                        };

                        if (yLoom != null && tLoom != null)
                        {
                            if (!string.IsNullOrEmpty(yLoom.SortNo) && !string.IsNullOrEmpty(tLoom.SortNo) && yLoom.SortNo != tLoom.SortNo)
                                rpmFactors.Add($"Sort changed from '{yLoom.SortNo}' to '{tLoom.SortNo}'");
                            if (!string.IsNullOrEmpty(yLoom.BeamNo) && !string.IsNullOrEmpty(tLoom.BeamNo) && yLoom.BeamNo != tLoom.BeamNo)
                                rpmFactors.Add($"Beam changed from '{yLoom.BeamNo}' to '{tLoom.BeamNo}'");
                        }

                        var desc = diffRpm < 0
                            ? $"RPM dropped by {Math.Abs(diffRpm)} (Yesterday: {yRPM}, Today: {tRPM})."
                            : $"RPM increased by {diffRpm} (Yesterday: {yRPM}, Today: {tRPM}).";

                        if (rpmFactors.Count > 1)
                        {
                            desc = (diffRpm < 0 ? "RPM dropped: " : "RPM increased: ") + string.Join("; ", rpmFactors) + ".";
                        }

                        result.VarianceReasons.Add(new ProductionVarianceReasonDto
                        {
                            LoomNo = lNo,
                            Type = diffRpm < 0 ? "RpmDrop" : "RpmIncrease",
                            YesterdayValue = yRPM,
                            TodayValue = tRPM,
                            Change = diffRpm,
                            Description = desc,
                            Factors = rpmFactors,
                            DetentionBreakdown = detBreakdownToday,
                            KnottingHours = knottingRec?.TimeHours,
                            GaittingHours = gaittingRec?.TimeHours,
                            KnottingRemarks = knottingRec?.Remarks,
                            GaittingRemarks = gaittingRec?.Remarks,
                            DailyTrend = dailyTrendList
                        });
                    }
                }
                
                result.VarianceReasons = result.VarianceReasons.OrderBy(v => Math.Abs(v.Change)).Reverse().ToList();

                // ── Analyze Loom-wise & RPM reasons for Production Variance (Last 7 Days) ──
                var start7D = today.AddDays(-7);
                var end7D = today;

                var last8DaysData = allProdData
                    .Where(p => p.ProductionDate >= start7D && p.ProductionDate <= end7D && targetLoomNos.Contains(p.LoomNo))
                    .GroupBy(p => new { p.LoomNo, p.ProductionDate })
                    .Select(g => new DailyProduction
                    {
                        LoomNo = g.Key.LoomNo,
                        ShiftName = "All",
                        ProductionDate = g.Key.ProductionDate,
                        ProductionMeters = g.Sum(p => p.ProductionMeters ?? 0m),
                        RPM = g.Any(p => (p.RPM ?? 0) > 0) ? (int)g.Where(p => (p.RPM ?? 0) > 0).Average(p => p.RPM!.Value) : 0,
                        StopMinutes = g.Sum(p => p.StopMinutes ?? 0m),
                        Efficiency = g.Any(p => (p.Efficiency ?? 0) > 0) ? g.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency!.Value) : 0m,
                        SortNo = g.Select(p => p.SortNo).FirstOrDefault(s => !string.IsNullOrEmpty(s)) ?? "",
                        BeamNo = g.Select(p => p.BeamNo).FirstOrDefault(b => !string.IsNullOrEmpty(b)) ?? "",
                        PPI = g.Any(p => (p.PPI ?? 0) > 0) ? g.Where(p => (p.PPI ?? 0) > 0).Average(p => p.PPI!.Value) : 0m,
                        EPI = g.Any(p => (p.EPI ?? 0) > 0) ? g.Where(p => (p.EPI ?? 0) > 0).Average(p => p.EPI!.Value) : 0m
                    })
                    .ToList();
                var allSeenLooms7D = last8DaysData
                    .Select(p => p.LoomNo)
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();

                var detention7D = await _context.DetentionData
                    .Where(d => d.Date >= start7D && d.Date <= today && targetLoomNos.Contains(d.LoomNo))
                    .AsNoTracking().ToListAsync();

                var ktg7D = await _context.KnottingGaittingData
                    .Where(k => k.Date >= start7D && k.Date <= today && targetLoomNos.Contains(k.LoomNo))
                    .AsNoTracking().ToListAsync();


                foreach (var lNo in allSeenLooms7D)
                {
                    var loom8Days = last8DaysData
                        .Where(p => p.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase))
                        .ToDictionary(p => p.ProductionDate);

                    var dates7D = Enumerable.Range(0, 8).Select(i => start7D.AddDays(i)).ToList();

                    var dailyTrendList = dates7D
                        .Select(d => {
                            loom8Days.TryGetValue(d, out var r);
                            return new DailyProductionTrendDto
                            {
                                Date = d.ToString("dd MMM"),
                                Production = r?.ProductionMeters ?? 0m,
                                Efficiency = r?.Efficiency ?? 0m
                            };
                        })
                        .ToList();

                    loom8Days.TryGetValue(today, out var tLoom);
                    var tProd = tLoom?.ProductionMeters ?? 0m;
                    var tRPM = tLoom?.RPM ?? 0;

                    var prevActiveDays = dates7D.Take(7)
                        .Select(d => loom8Days.TryGetValue(d, out var r) ? r : null)
                        .OfType<DailyProduction>()
                        .Where(r => (r.ProductionMeters ?? 0m) > 0)
                        .ToList();

                    // 1. Loom Stopped over 7 Days (Currently stopped, but was running earlier in the week)
                    if (tProd <= 0 && prevActiveDays.Any())
                    {
                        var lastActiveLoom = prevActiveDays.OrderByDescending(r => r.ProductionDate).First();
                        var lastActiveDate = lastActiveLoom.ProductionDate;
                        var lastActiveProd = lastActiveLoom.ProductionMeters ?? 0m;
                        var stopDate = lastActiveDate.AddDays(1);

                        var stopFactors = new List<string>();
                        var stopDayRecs = dates7D
                            .Where(d => d > lastActiveDate)
                            .Select(d => loom8Days.TryGetValue(d, out var r) ? r : null)
                            .OfType<DailyProduction>()
                            .ToList();

                        if (stopDayRecs.Any(r => (r.StopMinutes ?? 0) > 0))
                        {
                            var totalStops = stopDayRecs.Sum(r => r.StopMinutes ?? 0m);
                            stopFactors.Add($"Registered {totalStops:F0} minutes of downtime during inactive days");
                        }

                        var lastActiveSort = lastActiveLoom.SortNo;
                        var lastActiveBeam = lastActiveLoom.BeamNo;
                        
                        var nextSortLoom = stopDayRecs.FirstOrDefault(r => !string.IsNullOrEmpty(r.SortNo) && r.SortNo != lastActiveSort);
                        if (nextSortLoom != null)
                        {
                            stopFactors.Add($"Sort changed from '{lastActiveSort}' to '{nextSortLoom.SortNo}'");
                        }

                        var nextBeamLoom = stopDayRecs.FirstOrDefault(r => !string.IsNullOrEmpty(r.BeamNo) && r.BeamNo != lastActiveBeam);
                        if (nextBeamLoom != null)
                        {
                            stopFactors.Add($"Beam changed from '{lastActiveBeam}' to '{nextBeamLoom.BeamNo}'");
                        }

                        // Look up detention and KTG context during inactivity window
                        var lDetStop = detention7D
                            .Where(d => d.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase) && d.Date >= stopDate && d.Date <= today)
                            .ToList();
                        var lKtgStop = ktg7D
                            .Where(k => k.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase) && k.Date >= stopDate && k.Date <= today)
                            .ToList();

                        var detBreakdown = BuildDetentionBreakdown(lDetStop);
                        var knottingRec  = lKtgStop.FirstOrDefault(k => k.Category.ToLower().Contains("knotting"));
                        var gaittingRec  = lKtgStop.FirstOrDefault(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting"));

                        foreach (var cat in detBreakdown)
                            if (!stopFactors.Any(f => f.Contains(cat.Category)))
                                stopFactors.Add($"{cat.Category}: {cat.Minutes:F0} min");

                        if (lKtgStop.Any(k => k.Category.ToLower().Contains("knotting")))
                            stopFactors.Add($"Knotting activity: {lKtgStop.Where(k => k.Category.ToLower().Contains("knotting")).Sum(k => k.TimeHours):F1}h");
                        if (lKtgStop.Any(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")))
                            stopFactors.Add($"Gaitting activity: {lKtgStop.Where(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")).Sum(k => k.TimeHours):F1}h");

                        if (!stopFactors.Any())
                        {
                            stopFactors.Add($"No operational records captured starting {stopDate:dd MMM}");
                        }

                        var desc = $"Loom stopped on {stopDate:dd MMM}: lost {lastActiveProd:F1} meters of production compared to its last active run.";
                        if (stopFactors.Count > 0)
                        {
                            desc = $"Loom stopped on {stopDate:dd MMM}: lost {lastActiveProd:F1} meters. Factors: " + string.Join("; ", stopFactors) + ".";
                        }

                        result.VarianceReasons7Days.Add(new ProductionVarianceReasonDto
                        {
                            LoomNo = lNo,
                            Type = "Stop",
                            YesterdayValue = lastActiveProd,
                            TodayValue = 0,
                            Change = -lastActiveProd,
                            Description = desc,
                            Factors = stopFactors,
                            DetentionBreakdown = detBreakdown,
                            KnottingHours = lKtgStop.Any(k => k.Category.ToLower().Contains("knotting")) ? lKtgStop.Where(k => k.Category.ToLower().Contains("knotting")).Sum(k => k.TimeHours) : null,
                            GaittingHours = lKtgStop.Any(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")) ? lKtgStop.Where(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")).Sum(k => k.TimeHours) : null,
                            KnottingRemarks = lKtgStop.Any(k => k.Category.ToLower().Contains("knotting")) ? string.Join("; ", lKtgStop.Where(k => k.Category.ToLower().Contains("knotting") && !string.IsNullOrEmpty(k.Remarks)).Select(k => k.Remarks)) : null,
                            GaittingRemarks = lKtgStop.Any(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")) ? string.Join("; ", lKtgStop.Where(k => (k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")) && !string.IsNullOrEmpty(k.Remarks)).Select(k => k.Remarks)) : null,
                            DailyTrend = dailyTrendList
                        });
                    }
                    // 2. Loom Started over 7 Days (Currently running today, but was stopped at start of week or transitioned)
                    else if (tProd > 0)
                    {
                        var allActiveDays = dates7D
                            .Select(d => loom8Days.TryGetValue(d, out var r) ? r : null)
                            .OfType<DailyProduction>()
                            .Where(r => (r.ProductionMeters ?? 0m) > 0)
                            .OrderBy(r => r.ProductionDate)
                            .ToList();

                        var firstActiveLoom = allActiveDays.FirstOrDefault();
                        var isStartEvent = firstActiveLoom != null && firstActiveLoom.ProductionDate > start7D;

                        // Fetch today's detention and KTG data for running cases
                        var lDetToday = detention7D
                            .Where(d => d.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase) && d.Date == today)
                            .ToList();
                        var lKtgToday = ktg7D
                            .Where(k => k.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase) && k.Date == today)
                            .ToList();

                        var detBreakdownToday = BuildDetentionBreakdown(lDetToday);
                        var knottingRec  = lKtgToday.FirstOrDefault(k => k.Category.ToLower().Contains("knotting"));
                        var gaittingRec  = lKtgToday.FirstOrDefault(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting"));

                        if (isStartEvent && firstActiveLoom != null)
                        {
                            var startEventDate = firstActiveLoom.ProductionDate;
                            var startLoom = loom8Days[startEventDate];
                            var startFactors = new List<string>();

                            var priorDay = startEventDate.AddDays(-1);
                            loom8Days.TryGetValue(priorDay, out var priorLoom);

                            if (!string.IsNullOrEmpty(startLoom.SortNo))
                            {
                                if (priorLoom != null && !string.IsNullOrEmpty(priorLoom.SortNo) && priorLoom.SortNo != startLoom.SortNo)
                                    startFactors.Add($"New Sort '{startLoom.SortNo}' started");
                                else
                                    startFactors.Add($"Running Sort '{startLoom.SortNo}'");
                            }

                            if (!string.IsNullOrEmpty(startLoom.BeamNo))
                            {
                                if (priorLoom != null && !string.IsNullOrEmpty(priorLoom.BeamNo) && priorLoom.BeamNo != startLoom.BeamNo)
                                    startFactors.Add($"New Beam '{startLoom.BeamNo}' loaded");
                            }

                            if ((startLoom.Efficiency ?? 0) > 0)
                            {
                                startFactors.Add($"Operated at {startLoom.Efficiency:F1}% efficiency on start day");
                            }

                            // KTG & detention around start event
                            var lDetStart = detention7D
                                .Where(d => d.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase) && d.Date >= priorDay && d.Date <= startEventDate)
                                .ToList();
                            var lKtgStart = ktg7D
                                .Where(k => k.LoomNo.Equals(lNo, StringComparison.OrdinalIgnoreCase) && k.Date >= priorDay && k.Date <= startEventDate)
                                .ToList();

                            var detBreakdownStart = BuildDetentionBreakdown(lDetStart);

                            foreach (var cat in detBreakdownStart)
                                if (!startFactors.Any(f => f.Contains(cat.Category)))
                                    startFactors.Add($"{cat.Category}: {cat.Minutes:F0} min");

                            if (lKtgStart.Any(k => k.Category.ToLower().Contains("knotting")))
                                startFactors.Add($"Knotting: {lKtgStart.Where(k => k.Category.ToLower().Contains("knotting")).Sum(k => k.TimeHours):F1}h");
                            if (lKtgStart.Any(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")))
                                startFactors.Add($"Gaitting: {lKtgStart.Where(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")).Sum(k => k.TimeHours):F1}h");

                            if (!startFactors.Any())
                            {
                                startFactors.Add($"Began operation on {startEventDate:dd MMM}");
                            }

                            var desc = $"Loom started running on {startEventDate:dd MMM}: gained {tProd:F1} meters of production today.";
                            if (startFactors.Count > 0)
                            {
                                desc = $"Loom started running on {startEventDate:dd MMM}: gained {tProd:F1} meters. Factors: " + string.Join("; ", startFactors) + ".";
                            }

                            result.VarianceReasons7Days.Add(new ProductionVarianceReasonDto
                            {
                                LoomNo = lNo,
                                Type = "Start",
                                YesterdayValue = 0,
                                TodayValue = tProd,
                                Change = tProd,
                                Description = desc,
                                Factors = startFactors,
                                DetentionBreakdown = detBreakdownStart,
                                KnottingHours = lKtgStart.Any(k => k.Category.ToLower().Contains("knotting")) ? lKtgStart.Where(k => k.Category.ToLower().Contains("knotting")).Sum(k => k.TimeHours) : null,
                                GaittingHours = lKtgStart.Any(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")) ? lKtgStart.Where(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")).Sum(k => k.TimeHours) : null,
                                KnottingRemarks = lKtgStart.Any(k => k.Category.ToLower().Contains("knotting")) ? string.Join("; ", lKtgStart.Where(k => k.Category.ToLower().Contains("knotting") && !string.IsNullOrEmpty(k.Remarks)).Select(k => k.Remarks)) : null,
                                GaittingRemarks = lKtgStart.Any(k => k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")) ? string.Join("; ", lKtgStart.Where(k => (k.Category.ToLower().Contains("gaitting") || k.Category.ToLower().Contains("gatting")) && !string.IsNullOrEmpty(k.Remarks)).Select(k => k.Remarks)) : null,
                                DailyTrend = dailyTrendList
                            });
                        }
                        // 3 & 4. Running Loom Trend & RPM changes (Running both previously and today)
                        else if (prevActiveDays.Any())
                        {
                            var prevAvgProd = prevActiveDays.Average(r => r.ProductionMeters ?? 0m);
                            var prevAvgRPM = prevActiveDays.Any(r => (r.RPM ?? 0) > 0)
                                ? (decimal)prevActiveDays.Where(r => (r.RPM ?? 0) > 0).Average(r => r.RPM!.Value)
                                : 0m;

                            // 3. Significant Production Deviation from weekly average
                            if (Math.Abs(tProd - prevAvgProd) >= 10m)
                            {
                                var diff = tProd - prevAvgProd;
                                var changeFactors = new List<string>();

                                // Mathematical attribution: meters lost/gained per physical factor
                                decimal? dtLoss = null, speedLoss = null, effLoss = null, densityLoss = null;
                                if (tLoom != null && prevActiveDays.Any())
                                {
                                    var baseRpm     = (decimal)prevActiveDays.Where(r => (r.RPM ?? 0) > 0).Average(r => r.RPM ?? 0);
                                    var baseEff     = prevActiveDays.Average(r => r.Efficiency ?? 0m);
                                    var basePpi     = prevActiveDays.Where(r => (r.PPI ?? 0) > 0).Average(r => r.PPI ?? 0);
                                    var baseRuntime = prevActiveDays.Average(r => r.RunMinutes ?? (1440m - (r.StopMinutes ?? 0m)));
                                    
                                    var todayRpm    = (decimal)(tLoom.RPM ?? 0);
                                    var todayEff    = tLoom.Efficiency ?? 0m;
                                    var todayPpi    = tLoom.PPI ?? 0m;
                                    var todayRuntime = tLoom.RunMinutes ?? (1440m - (tLoom.StopMinutes ?? 0m));

                                    (dtLoss, speedLoss, effLoss, densityLoss) = ComputeAttributedLosses(
                                        baseRpm, baseEff, basePpi, baseRuntime,
                                        todayRpm, todayEff, todayPpi, todayRuntime);
                                }

                                var prevSorts = prevActiveDays.Where(r => !string.IsNullOrEmpty(r.SortNo)).Select(r => r.SortNo!).ToList();
                                var prevCommonSort = prevSorts.GroupBy(s => s).OrderByDescending(g => g.Count()).Select(g => g.Key).FirstOrDefault();
                                
                                var prevBeams = prevActiveDays.Where(r => !string.IsNullOrEmpty(r.BeamNo)).Select(r => r.BeamNo!).ToList();
                                var prevCommonBeam = prevBeams.GroupBy(b => b).OrderByDescending(g => g.Count()).Select(g => g.Key).FirstOrDefault();

                                if (!string.IsNullOrEmpty(tLoom?.SortNo) && !string.IsNullOrEmpty(prevCommonSort) && tLoom.SortNo != prevCommonSort)
                                    changeFactors.Add($"Sort changed from '{prevCommonSort}' to '{tLoom.SortNo}'");
                                
                                if (!string.IsNullOrEmpty(tLoom?.BeamNo) && !string.IsNullOrEmpty(prevCommonBeam) && tLoom.BeamNo != prevCommonBeam)
                                    changeFactors.Add($"Beam changed from '{prevCommonBeam}' to '{tLoom.BeamNo}'");

                                var prevAvgStop = prevActiveDays.Average(r => r.StopMinutes ?? 0m);
                                var tStop = tLoom?.StopMinutes ?? 0m;
                                if (Math.Abs(tStop - prevAvgStop) >= 15m)
                                {
                                    var diffStop = tStop - prevAvgStop;
                                    changeFactors.Add(diffStop > 0 
                                        ? $"Downtime increased by {diffStop:F0} mins compared to weekly avg ({prevAvgStop:F0}m)"
                                        : $"Downtime decreased by {Math.Abs(diffStop):F0} mins compared to weekly avg ({prevAvgStop:F0}m)");
                                }

                                var prevAvgEff = prevActiveDays.Average(r => r.Efficiency ?? 0m);
                                var tEff = tLoom?.Efficiency ?? 0m;
                                if (Math.Abs(tEff - prevAvgEff) >= 2.0m)
                                {
                                    var diffEff = tEff - prevAvgEff;
                                    changeFactors.Add(diffEff < 0
                                        ? $"Efficiency dropped by {Math.Abs(diffEff):F1}% compared to weekly avg ({prevAvgEff:F1}%)"
                                        : $"Efficiency increased by {diffEff:F1}% compared to weekly avg ({prevAvgEff:F1}%)");
                                }

                                if (prevAvgRPM > 0 && tRPM > 0 && Math.Abs(tRPM - prevAvgRPM) >= 15)
                                {
                                    var diffRPM = tRPM - prevAvgRPM;
                                    changeFactors.Add(diffRPM < 0
                                        ? $"RPM dropped by {Math.Abs(diffRPM):F0} compared to weekly avg ({prevAvgRPM:F0})"
                                        : $"RPM increased by {diffRPM:F0} compared to weekly avg ({prevAvgRPM:F0})");
                                }

                                var stopDaysCount = dates7D.Take(7).Count(d => !loom8Days.TryGetValue(d, out var r) || (r.ProductionMeters ?? 0) <= 0);
                                if (stopDaysCount > 0)
                                {
                                    changeFactors.Add($"Loom had {stopDaysCount} inactive day(s) during the week");
                                }

                                // Detention and KTG details on today
                                foreach (var cat in detBreakdownToday.Where(c => c.Minutes >= 15))
                                    changeFactors.Add($"{cat.Category}: {cat.Minutes:F0} min");

                                if (knottingRec != null) changeFactors.Add($"Knotting: {knottingRec.TimeHours:F1}h");
                                if (gaittingRec != null) changeFactors.Add($"Gaitting: {gaittingRec.TimeHours:F1}h");

                                var desc = diff < 0 
                                    ? $"Production dropped by {Math.Abs(diff):F1} meters today compared to weekly average of {prevAvgProd:F1} meters."
                                    : $"Production increased by {diff:F1} meters today compared to weekly average of {prevAvgProd:F1} meters.";

                                if (changeFactors.Count > 0)
                                {
                                    desc = (diff < 0 ? "Production dropped today: " : "Production increased today: ") + string.Join("; ", changeFactors) + ".";
                                }

                                result.VarianceReasons7Days.Add(new ProductionVarianceReasonDto
                                {
                                    LoomNo = lNo,
                                    Type = diff < 0 ? "Drop" : "Increase",
                                    YesterdayValue = prevAvgProd,
                                    TodayValue = tProd,
                                    Change = diff,
                                    Description = desc,
                                    Factors = changeFactors,
                                    DowntimeLossMeters = dtLoss,
                                    SpeedLossMeters = speedLoss,
                                    EfficiencyLossMeters = effLoss,
                                    DensityLossMeters = densityLoss,
                                    DetentionBreakdown = detBreakdownToday,
                                    KnottingHours = knottingRec?.TimeHours,
                                    GaittingHours = gaittingRec?.TimeHours,
                                    KnottingRemarks = knottingRec?.Remarks,
                                    GaittingRemarks = gaittingRec?.Remarks,
                                    DailyTrend = dailyTrendList
                                });
                            }

                            // 4. Significant RPM Deviation from weekly average
                            if (prevAvgRPM > 0 && tRPM > 0 && Math.Abs(tRPM - prevAvgRPM) >= 30)
                            {
                                var diffRpm = tRPM - prevAvgRPM;
                                var rpmFactors = new List<string> {
                                    diffRpm < 0 
                                        ? $"RPM dropped by {Math.Abs(diffRpm):F0} compared to weekly avg ({prevAvgRPM:F0})"
                                        : $"RPM increased by {diffRpm:F0} compared to weekly avg ({prevAvgRPM:F0})"
                                };

                                var prevSorts = prevActiveDays.Where(r => !string.IsNullOrEmpty(r.SortNo)).Select(r => r.SortNo!).ToList();
                                var prevCommonSort = prevSorts.GroupBy(s => s).OrderByDescending(g => g.Count()).Select(g => g.Key).FirstOrDefault();
                                
                                var prevBeams = prevActiveDays.Where(r => !string.IsNullOrEmpty(r.BeamNo)).Select(r => r.BeamNo!).ToList();
                                var prevCommonBeam = prevBeams.GroupBy(b => b).OrderByDescending(g => g.Count()).Select(g => g.Key).FirstOrDefault();

                                if (!string.IsNullOrEmpty(tLoom?.SortNo) && !string.IsNullOrEmpty(prevCommonSort) && tLoom.SortNo != prevCommonSort)
                                    rpmFactors.Add($"Sort changed from '{prevCommonSort}' to '{tLoom.SortNo}'");
                                
                                if (!string.IsNullOrEmpty(tLoom?.BeamNo) && !string.IsNullOrEmpty(prevCommonBeam) && tLoom.BeamNo != prevCommonBeam)
                                    rpmFactors.Add($"Beam changed from '{prevCommonBeam}' to '{tLoom.BeamNo}'");

                                // Detention and KTG details on today
                                foreach (var cat in detBreakdownToday.Where(c => c.Minutes >= 15))
                                    rpmFactors.Add($"{cat.Category}: {cat.Minutes:F0} min");

                                if (knottingRec != null) rpmFactors.Add($"Knotting: {knottingRec.TimeHours:F1}h");
                                if (gaittingRec != null) rpmFactors.Add($"Gaitting: {gaittingRec.TimeHours:F1}h");

                                var desc = diffRpm < 0
                                    ? $"RPM dropped by {Math.Abs(diffRpm):F0} today compared to weekly average of {prevAvgRPM:F0} RPM."
                                    : $"RPM increased by {diffRpm:F0} today compared to weekly average of {prevAvgRPM:F0} RPM.";

                                if (rpmFactors.Count > 1)
                                {
                                    desc = (diffRpm < 0 ? "RPM dropped today: " : "RPM increased today: ") + string.Join("; ", rpmFactors) + ".";
                                }

                                result.VarianceReasons7Days.Add(new ProductionVarianceReasonDto
                                {
                                    LoomNo = lNo,
                                    Type = diffRpm < 0 ? "RpmDrop" : "RpmIncrease",
                                    YesterdayValue = prevAvgRPM,
                                    TodayValue = tRPM,
                                    Change = diffRpm,
                                    Description = desc,
                                    Factors = rpmFactors,
                                    DetentionBreakdown = detBreakdownToday,
                                    KnottingHours = knottingRec?.TimeHours,
                                    GaittingHours = gaittingRec?.TimeHours,
                                    KnottingRemarks = knottingRec?.Remarks,
                                    GaittingRemarks = gaittingRec?.Remarks,
                                    DailyTrend = dailyTrendList
                                });
                            }
                        }
                    }
                }

                result.VarianceReasons7Days = result.VarianceReasons7Days.OrderBy(v => Math.Abs(v.Change)).Reverse().ToList();

                return Ok(result);
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        // -----------------------------------------------------------
        //  9. Count & Loom Detail Reports
        //  Returns data based on report type parameter
        // -----------------------------------------------------------
        [HttpGet("count-loom/{type}")]
        public async Task<ActionResult<CountLoomReportDto>> GetCountLoomReport(
            string type,
            [FromQuery] DateTime? startDate = null,
            [FromQuery] DateTime? endDate = null,
            [FromQuery] string? shift = null,
            [FromQuery] string? groupIds = null,
            [FromQuery] string? sheds = null)
        {
            var loomsQuery = _context.LoomMaster.AsQueryable();

            // Group Filter (LoomGroups) - supports multi-select groupIds
            if (!string.IsNullOrEmpty(groupIds))
            {
                var groupIdsList = groupIds.Split(',').Select(int.Parse).ToList();
                var dbGroups = await _context.LoomGroups.AsNoTracking().Where(g => groupIdsList.Contains(g.GroupId)).ToListAsync();
                var allGroupLoomNos = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var group in dbGroups)
                {
                    var loomList = ParseLoomRanges(group.LoomRanges);
                    foreach (var loom in loomList)
                    {
                        allGroupLoomNos.Add(loom.ToString());
                    }
                }
                loomsQuery = loomsQuery.Where(l => allGroupLoomNos.Contains(l.LoomNo));
            }

            // Shed Filter - supports multi-select sheds
            if (!string.IsNullOrEmpty(sheds))
            {
                var shedsList = sheds.Split(',').Select(s => s.Trim()).ToList();
                loomsQuery = loomsQuery.Where(l => shedsList.Contains(l.WvgShed ?? "Other"));
            }

            var looms = await loomsQuery.ToListAsync();
            var sorts = await _context.SortMaster.ToListAsync();

            // Get current sort assignments based on Date and Shift
            var targetEndOnly = endDate.HasValue ? DateOnly.FromDateTime(endDate.Value) : DateOnly.FromDateTime(DateTime.UtcNow);
            var isSingleDate = !startDate.HasValue || DateOnly.FromDateTime(startDate.Value) == targetEndOnly;

            // PERFORMANCE OPTIMIZATION: Reduce lookback if looking at a single date
            // For historical integrity, we only care about what was on the loom on THAT day
            var sortLookbackDate = isSingleDate ? targetEndOnly : targetEndOnly.AddDays(-30);
            
            var sortProdQuery = _context.DailyProduction.AsNoTracking()
                .Where(p => p.ProductionDate >= sortLookbackDate && p.ProductionDate <= targetEndOnly);

            if (!string.IsNullOrEmpty(shift) && shift != "All")
            {
                sortProdQuery = sortProdQuery.Where(p => p.ShiftName == shift);
            }

            var loomSorts = await sortProdQuery
                .GroupBy(p => p.LoomNo)
                .Select(g => new { LoomNo = g.Key, SortNo = g.OrderByDescending(p => p.ProductionDate).First().SortNo })
                .ToListAsync();
            var loomSortLookup = loomSorts.ToDictionary(x => x.LoomNo, x => x.SortNo ?? "", StringComparer.OrdinalIgnoreCase);

            // OPTIMIZATION: Pre-group looms by their current SortNo to avoid scanning looms list inside loops
            var loomsBySort = looms
                .Where(l => loomSortLookup.ContainsKey(l.LoomNo))
                .GroupBy(l => loomSortLookup[l.LoomNo])
                .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.OrdinalIgnoreCase);

            // Get snapshots for the target period to ensure historical details are accurate
            var snapshotDateStart = startDate.HasValue ? DateOnly.FromDateTime(startDate.Value) : targetEndOnly;
            var snapshots = await _context.SortAssignmentSnapshots.AsNoTracking()
                .Where(s => s.ProductionDate >= snapshotDateStart && s.ProductionDate <= targetEndOnly)
                .ToListAsync();

            if (!snapshots.Any())
            {
                return Ok(new CountLoomReportDto { 
                    TotalLooms = looms.Count, 
                    Message = "Please upload data for the selected date in Datewise Sort Master." 
                });
            }
            
            // Map snapshots by LoomNo (Latest in period)
            var snapshotLookup = snapshots
                .OrderByDescending(s => s.ProductionDate)
                .GroupBy(s => s.LoomNo)
                .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

            // Sort-based lookup for historical sort details
            var sortSnapshotLookup = snapshots
                .Where(s => !string.IsNullOrEmpty(s.SortNo))
                .OrderByDescending(s => s.ProductionDate)
                .GroupBy(s => s.SortNo!)
                .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

            var result = new CountLoomReportDto { TotalLooms = looms.Count };
            int id = 1;

            switch (type.ToLower())
            {
                case "weft-count-wise":
                    var loomToDetails = looms.Select(l => {
                        var snap = snapshotLookup.ContainsKey(l.LoomNo) ? snapshotLookup[l.LoomNo] : null;
                        var prodSortNo = loomSortLookup.ContainsKey(l.LoomNo) ? loomSortLookup[l.LoomNo] : "";
                        
                        // If no loom-specific snapshot, try finding historical snapshot for this SortNo in current period
                        if (snap == null && !string.IsNullOrEmpty(prodSortNo) && sortSnapshotLookup.ContainsKey(prodSortNo))
                        {
                            snap = sortSnapshotLookup[prodSortNo];
                        }

                        if (snap == null) return null;
                        
                        return new {
                            Loom = l,
                            SortNo = snap.SortNo ?? "N/A",
                            WeftCount = snap.WeftCount1 ?? "N/A",
                            Material = snap.WeftMaterial1 ?? "",
                            YarnType = snap.WeftYarnType1 ?? "",
                            Blend = snap.WeftBlendPer1 ?? ""
                        };
                    })
                    .Where(x => x != null)
                    .GroupBy(x => new { x!.WeftCount, x!.Material, x!.YarnType, x!.Blend, x!.SortNo })
                    .OrderBy(g => g.Key.WeftCount);

                    foreach (var g in loomToDetails)
                    {
                        var first = g.First();
                        var groupedLoomNos = g.OrderBy(x => x!.Loom.LoomNo).Select(x => x!.Loom.LoomNo).ToList();
                        
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++,
                            SortNo = g.Key.SortNo,
                            GroupKey = g.Key.WeftCount,
                            Description = $"Weft Count: {g.Key.WeftCount}",
                            Value1 = groupedLoomNos.Count.ToString(),
                            Value1Label = "Loom Count",
                            Value3 = string.Join(", ", groupedLoomNos),
                            Value3Label = "Loom Nos",
                            WeftMaterial = g.Key.Material,
                            WeftYarnType = g.Key.YarnType,
                            WeftBlend = g.Key.Blend
                        });
                    }
                    break;

                case "weft-loom-number":
                    var loomBySortDetails = looms.Select(l => {
                        var snap = snapshotLookup.ContainsKey(l.LoomNo) ? snapshotLookup[l.LoomNo] : null;
                        var prodSortNo = loomSortLookup.ContainsKey(l.LoomNo) ? loomSortLookup[l.LoomNo] : "";
                        
                        // Priority: Loom Snapshot -> Sort Snapshot
                        if (snap == null && !string.IsNullOrEmpty(prodSortNo) && sortSnapshotLookup.ContainsKey(prodSortNo))
                        {
                            snap = sortSnapshotLookup[prodSortNo];
                        }

                        if (snap == null) return null;
                        
                        return new {
                            Loom = l,
                            SortNo = snap.SortNo ?? "N/A",
                            Shed = l.WvgShed ?? "Unknown",
                            WeftCount = snap.WeftCount1 ?? "N/A",
                            Material = snap.WeftMaterial1 ?? "",
                            YarnType = snap.WeftYarnType1 ?? "",
                            Blend = snap.WeftBlendPer1 ?? ""
                        };
                    })
                    .Where(x => x != null)
                    .GroupBy(x => new { x!.SortNo, x!.Shed })
                    .OrderBy(g => g.Key.SortNo);

                    foreach (var g in loomBySortDetails)
                    {
                        var first = g.First()!;
                        var groupedLoomNos = g.OrderBy(x => x!.Loom.LoomNo).Select(x => x!.Loom.LoomNo).ToList();
                        
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++,
                            SortNo = g.Key.SortNo,
                            GroupKey = first.WeftCount,
                            Description = $"Weft: {first.WeftCount}",
                            Value1 = string.Join(", ", groupedLoomNos),
                            Value1Label = "Loom Nos",
                            Extra = g.Key.Shed,
                            WeftMaterial = first.Material,
                            WeftYarnType = first.YarnType,
                            WeftBlend = first.Blend
                        });
                    }
                    break;

                case "loom-program":
                    foreach (var loom in looms.OrderBy(l => l.LoomNo))
                    {
                        var snap = snapshotLookup.ContainsKey(loom.LoomNo) ? snapshotLookup[loom.LoomNo] : null;
                        var prodSortNo = loomSortLookup.ContainsKey(loom.LoomNo) ? loomSortLookup[loom.LoomNo] : "";
                        
                        if (snap == null && !string.IsNullOrEmpty(prodSortNo) && sortSnapshotLookup.ContainsKey(prodSortNo))
                        {
                            snap = sortSnapshotLookup[prodSortNo];
                        }

                        if (snap == null) continue;
                        
                        var ppi = (snap.PicksInch1 ?? 0) + (snap.PicksInch2 ?? 0) + (snap.PicksInch3 ?? 0);

                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, LoomNo = loom.LoomNo, SortNo = snap.SortNo ?? "",
                            GroupKey = loom.WvgShed ?? "Unknown",
                            Description = snap.Weave ?? "N/A",
                            Value1 = (snap.EndsInch1 ?? 0).ToString(), Value1Label = "EPI",
                            Value2 = ppi.ToString(), Value2Label = "PPI",
                            Extra = loom.LoomType ?? ""
                        });
                    }
                    break;

                case "sort-summary":
                    // Use only snapshots for the period
                    var snapshotsInPeriod = snapshots
                        .Where(s => !string.IsNullOrEmpty(s.SortNo))
                        .GroupBy(s => s.SortNo!)
                        .Select(g => g.First())
                        .OrderBy(s => s.SortNo);

                    foreach (var snap in snapshotsInPeriod)
                    {
                        var sortNo = snap.SortNo!;
                        var loomsForThisSort = loomsBySort.ContainsKey(sortNo) ? loomsBySort[sortNo] : new List<LoomMaster>();
                        
                        var ppi = (snap.PicksInch1 ?? 0) + (snap.PicksInch2 ?? 0) + (snap.PicksInch3 ?? 0);
                        
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, SortNo = sortNo,
                            GroupKey = sortNo,
                            Description = $"EPI: {snap.EndsInch1 ?? 0}, PPI: {ppi}, Reed: {snap.ReedCount ?? "0"}",
                            Value1 = loomsForThisSort.Count.ToString(), Value1Label = "Loom Count",
                            Value2 = (snap.UnsizedGlm ?? 0).ToString(), Value2Label = "GLM",
                            Value3 = (snap.UnsizedGsm ?? 0).ToString(), Value3Label = "GSM",
                            Extra = snap.ReedSpace ?? ""
                        });
                    }
                    break;

                case "loom-type":
                    var typeGroups = looms.GroupBy(l => l.LoomType ?? "Unknown").OrderBy(g => g.Key);
                    foreach (var g in typeGroups)
                    {
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, GroupKey = g.Key, Description = $"Loom Type: {g.Key}",
                            Value1 = g.Count().ToString(), Value1Label = "Loom Count",
                            Extra = string.Join(", ", g.Take(5).Select(l => l.LoomNo.ToString()))
                        });
                    }
                    break;

                case "weave-wise":
                    var weaveSnapshots = snapshots
                        .Where(s => !string.IsNullOrEmpty(s.Weave))
                        .GroupBy(s => s.Weave!)
                        .OrderBy(g => g.Key);

                    foreach (var g in weaveSnapshots)
                    {
                        var sortNosInWeave = g.Select(s => s.SortNo).ToHashSet();
                        int loomCount = 0;
                        foreach (var sNo in sortNosInWeave)
                        {
                            if (!string.IsNullOrEmpty(sNo) && loomsBySort.ContainsKey(sNo))
                            {
                                loomCount += loomsBySort[sNo].Count;
                            }
                        }

                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, GroupKey = g.Key, Description = $"Weave: {g.Key}",
                            Value1 = loomCount.ToString(), Value1Label = "Loom Count",
                            Value2 = sortNosInWeave.Count.ToString(), Value2Label = "Sort Count"
                        });
                    }
                    break;

                case "frame-wise":
                    var frameGroups = looms.GroupBy(l => l.NoOfFrames ?? "Unknown").OrderBy(g => g.Key);
                    foreach (var g in frameGroups)
                    {
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, GroupKey = g.Key, Description = $"Frames: {g.Key}",
                            Value1 = g.Count().ToString(), Value1Label = "Loom Count",
                            Extra = string.Join(", ", g.Take(5).Select(l => l.LoomNo.ToString()))
                        });
                    }
                    break;

                case "ags-details":
                    var agsGroups = looms.GroupBy(l => l.Ags ?? "Unknown").OrderBy(g => g.Key);
                    foreach (var g in agsGroups)
                    {
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, GroupKey = g.Key, Description = $"AGS: {g.Key}",
                            Value1 = g.Count().ToString(), Value1Label = "Loom Count",
                            Extra = string.Join(", ", g.Take(5).Select(l => l.LoomNo.ToString()))
                        });
                    }
                    break;

                case "name-selvedge":
                    var nsSorts = sorts.Where(s => s.SortNo.EndsWith("NS", StringComparison.OrdinalIgnoreCase)).ToList();
                    foreach (var sort in nsSorts.OrderBy(s => s.SortNo))
                    {
                        var groupedLooms = looms.Where(l => loomSortLookup.ContainsKey(l.LoomNo) && loomSortLookup[l.LoomNo] == sort.SortNo)
                            .OrderBy(l => l.LoomNo)
                            .Select(l => l.LoomNo)
                            .ToList();

                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, 
                            SortNo = sort.SortNo,
                            GroupKey = sort.SortNo,
                            Description = sort.Weave ?? "Name Selvedge",
                            Value1 = groupedLooms.Count.ToString(), Value1Label = "Loom Count",
                            Value3 = string.Join(", ", groupedLooms), Value3Label = "Loom Nos",
                            Extra = sort.ReedSpace ?? ""
                        });
                    }
                    break;

                case "avg-epi":
                    var epiGroups = sorts.Where(s => s.EndsInch1.HasValue && s.EndsInch1 > 0)
                        .GroupBy(s => Math.Round(s.EndsInch1!.Value / 10) * 10)
                        .OrderBy(g => g.Key);
                    foreach (var g in epiGroups)
                    {
                        var sortNos = g.Select(s => s.SortNo).ToHashSet();
                        var loomCount = looms.Count(l => loomSortLookup.ContainsKey(l.LoomNo) && sortNos.Contains(loomSortLookup[l.LoomNo]));
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, GroupKey = $"{g.Key}",
                            Description = $"EPI Range: {g.Key - 5} - {g.Key + 5}",
                            Value1 = Math.Round(g.Average(s => s.EndsInch1!.Value), 1).ToString(), Value1Label = "Avg EPI",
                            Value2 = loomCount.ToString(), Value2Label = "Loom Count"
                        });
                    }
                    break;

                case "avg-ppi":
                    var ppiGroups = sorts.Where(s => ((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0)) > 0)
                        .GroupBy(s => Math.Round((double)((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0)) / 10.0) * 10.0)
                        .OrderBy(g => g.Key);
                    foreach (var g in ppiGroups)
                    {
                        var sortNos = g.Select(s => s.SortNo).ToHashSet();
                        var loomCount = looms.Count(l => loomSortLookup.ContainsKey(l.LoomNo) && sortNos.Contains(loomSortLookup[l.LoomNo]));
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, GroupKey = $"{g.Key}",
                            Description = $"PPI Range: {g.Key - 5} - {g.Key + 5}",
                            Value1 = Math.Round(g.Average(s => (double)((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0))), 1).ToString(), Value1Label = "Avg PPI",
                            Value2 = loomCount.ToString(), Value2Label = "Loom Count"
                        });
                    }
                    break;

                case "avg-reed-count":
                    var reedGroups = sorts.Where(s => !string.IsNullOrEmpty(s.ReedCount) && double.TryParse(s.ReedCount, out _))
                        .GroupBy(s => Math.Round(double.Parse(s.ReedCount!) / 10) * 10)
                        .OrderBy(g => g.Key);
                    foreach (var g in reedGroups)
                    {
                        var sortNos = g.Select(s => s.SortNo).ToHashSet();
                        var loomCount = looms.Count(l => loomSortLookup.ContainsKey(l.LoomNo) && sortNos.Contains(loomSortLookup[l.LoomNo]));
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, GroupKey = $"{g.Key}",
                            Description = $"Reed Count Range: {g.Key - 5} - {g.Key + 5}",
                            Value1 = Math.Round(g.Average(s => double.Parse(s.ReedCount!)), 1).ToString(), Value1Label = "Avg Reed Count",
                            Value2 = loomCount.ToString(), Value2Label = "Loom Count"
                        });
                    }
                    break;

                default:
                    return BadRequest($"Unknown report type: {type}");
            }

            return Ok(result);
        }

        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  POST Endpoints for Manual Entry & Import
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

        // Knotting & Gaitting
        [HttpPost("knotting-gaitting")]
        [PeeVee.API.Attributes.PagePermission("Knotting & Gaitting Report")]
        public async Task<IActionResult> CreateKnottingGaitting([FromBody] KnottingGaittingData data)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);
            
            data.IsManualEntry = true;
            data.CreatedDate = DateTime.Now; 
            data.CreatedBy = User.Identity?.Name ?? "System"; // Set CreatedBy
            _knottingRepo.Add(data);
            await _knottingRepo.SaveChangesAsync();
            
            return Ok(data);
        }

        [HttpPost("knotting-gaitting/bulk")]
        [PeeVee.API.Attributes.PagePermission("Knotting & Gaitting Report")]
        public async Task<IActionResult> CreateKnottingGaittingBulk([FromBody] IEnumerable<KnottingGaittingData> dataList)
        {
            if (dataList == null || !dataList.Any()) return BadRequest("No data provided");

            var user = User.Identity?.Name ?? "System";
            foreach (var item in dataList)
            {
                Console.WriteLine($"[API] Bulk Item - Date: {item.Date}, Loom: {item.LoomNo}");
                item.IsManualEntry = true;
                item.CreatedDate = DateTime.Now;
                item.CreatedBy = user; // Set CreatedBy
                _knottingRepo.Add(item);
            }
            Console.WriteLine($"[API] Bulk Save Complete. Count: {dataList.Count()}");
            await _knottingRepo.SaveChangesAsync();

            return Ok(new { Count = dataList.Count() });
        }

        [HttpDelete("knotting-gaitting/sheet")]
        [PeeVee.API.Attributes.PagePermission("Knotting & Gaitting Report")]
        public async Task<IActionResult> DeleteKnottingGaittingSheet([FromQuery] DateOnly date, [FromQuery] string shift)
        {
            var existing = await _context.KnottingGaittingData
                .Where(d => d.Date == date && (shift == "All" || d.Shift == shift))
                .ToListAsync();

            if (!existing.Any()) return NotFound("No records found for the specified date and shift.");

            _context.KnottingGaittingData.RemoveRange(existing);
            await _context.SaveChangesAsync();

            await _audit.LogAsync(
                "Delete",
                $"Deleted {existing.Count} records for Date: {date}, Shift: {shift}"
            );

            return Ok(new { Message = $"Deleted {existing.Count} records successfully." });
        }

        // Machine Wise
        [HttpPost("machine-wise")]
        [PeeVee.API.Attributes.PagePermission("Machine Wise Report")]
        public async Task<IActionResult> CreateMachineWise([FromBody] MachineProductionData data)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            data.IsManualEntry = true;
            data.TotalProduction = data.ShiftA + data.ShiftB + data.ShiftC;
            _machineRepo.Add(data);
            await _machineRepo.SaveChangesAsync();

            return Ok(data);
        }

        [HttpPost("machine-wise/bulk")]
        [PeeVee.API.Attributes.PagePermission("Machine Wise Report")]
        public async Task<IActionResult> CreateMachineWiseBulk([FromBody] IEnumerable<MachineProductionData> dataList)
        {
            if (dataList == null || !dataList.Any()) return BadRequest("No data provided");

            foreach (var item in dataList)
            {
                item.IsManualEntry = true;
                item.TotalProduction = item.ShiftA + item.ShiftB + item.ShiftC;
                _machineRepo.Add(item);
            }
            await _machineRepo.SaveChangesAsync();

            return Ok(new { Count = dataList.Count() });
        }

        [HttpDelete("machine-wise/sheet")]
        [PeeVee.API.Attributes.PagePermission("Machine Wise Report")]
        public async Task<IActionResult> DeleteMachineWiseSheet([FromQuery] DateOnly date)
        {
            var existing = await _context.MachineProductionData
                .Where(d => d.Date == date)
                .ToListAsync();

            if (!existing.Any()) return NotFound("No records found for the specified date.");

            _context.MachineProductionData.RemoveRange(existing);
            await _context.SaveChangesAsync();

            await _audit.LogAsync(
                "Delete",
                $"Deleted {existing.Count} records for Date: {date}"
            );

            return Ok(new { Message = $"Deleted {existing.Count} records successfully." });
        }

        // Detention
        [HttpPost("detentions")]
        [PeeVee.API.Attributes.PagePermission("Detention Report")]
        public async Task<IActionResult> CreateDetention([FromBody] DetentionData data)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            data.IsManualEntry = true;
            data.TotalDetention = (data.BeamKnotting ?? 0m) + (data.BeamGaitting ?? 0m) + (data.ReedChange ?? 0m) + 
                                  (data.Electrical ?? 0m) + (data.Maintenance ?? 0m) + (data.ReKnotting ?? 0m) + (data.Other ?? 0m);
            
            if (data.CreatedAt == default) data.CreatedAt = DateTime.Now;
            _detentionRepo.Add(data);
            await _detentionRepo.SaveChangesAsync();

            return Ok(data);
        }

        [HttpPost("detentions/bulk")]
        [PeeVee.API.Attributes.PagePermission("Detention Report")]
        public async Task<IActionResult> CreateDetentionBulk([FromBody] IEnumerable<DetentionData> dataList)
        {
            if (dataList == null || !dataList.Any()) return BadRequest("No data provided");

            foreach (var item in dataList)
            {
                item.IsManualEntry = true;
                item.TotalDetention = (item.BeamKnotting ?? 0m) + (item.BeamGaitting ?? 0m) + (item.ReedChange ?? 0m) + 
                                      (item.Electrical ?? 0m) + (item.Maintenance ?? 0m) + (item.ReKnotting ?? 0m) + (item.Other ?? 0m);

                if (item.CreatedAt == default) item.CreatedAt = DateTime.Now;
                _detentionRepo.Add(item);
            }
            await _detentionRepo.SaveChangesAsync();

            return Ok(new { Count = dataList.Count() });
        }

        [HttpDelete("detentions/sheet")]
        [PeeVee.API.Attributes.PagePermission("Detention Report")]
        public async Task<IActionResult> DeleteDetentionSheet([FromQuery] DateOnly date)
        {
            var existing = await _context.DetentionData
                .Where(d => d.Date == date)
                .ToListAsync();

            if (!existing.Any()) return NotFound("No records found for the specified date and shift.");

            _context.DetentionData.RemoveRange(existing);
            await _context.SaveChangesAsync();

            await _audit.LogAsync(
                "Delete",
                $"Deleted {existing.Count} records for Date: {date}"
            );

            return Ok(new { Message = $"Deleted {existing.Count} records successfully." });
        }

        [HttpPut("knotting-gaitting/{id}")]
        [PeeVee.API.Attributes.PagePermission("Knotting & Gaitting Report")]
        public async Task<IActionResult> UpdateKnottingGaitting(int id, KnottingGaittingData data)
        {
            var existing = await _knottingRepo.GetByIdAsync(id);
            if (existing == null) return NotFound();

            existing.Date = data.Date;
            existing.Shift = data.Shift;
            existing.LoomNo = data.LoomNo;
            existing.Category = data.Category;
            existing.TimeHours = data.TimeHours;
            existing.Remarks = data.Remarks;

            await _knottingRepo.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("knotting-gaitting/{id}")]
        [PeeVee.API.Attributes.PagePermission("Knotting & Gaitting Report")]
        public async Task<IActionResult> DeleteKnottingGaitting(int id)
        {
            var existing = await _knottingRepo.GetByIdAsync(id);
            if (existing == null) return NotFound();

            _knottingRepo.Delete(existing);
            await _knottingRepo.SaveChangesAsync();
            return NoContent();
        }

        [HttpPut("machine-wise/{id}")]
        [PeeVee.API.Attributes.PagePermission("Machine Wise Report")]
        public async Task<IActionResult> UpdateMachineWise(int id, MachineProductionData data)
        {
            var existing = await _machineRepo.GetByIdAsync(id);
            if (existing == null) return NotFound();

            existing.Date = data.Date;
            existing.MachineName = data.MachineName;
            existing.ShiftA = data.ShiftA;
            existing.ShiftB = data.ShiftB;
            existing.ShiftC = data.ShiftC;
            existing.TotalProduction = data.ShiftA + data.ShiftB + data.ShiftC;

            await _machineRepo.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("machine-wise/{id}")]
        [PeeVee.API.Attributes.PagePermission("Machine Wise Report")]
        public async Task<IActionResult> DeleteMachineWise(int id)
        {
            var existing = await _machineRepo.GetByIdAsync(id);
            if (existing == null) return NotFound();

            _machineRepo.Delete(existing);
            await _machineRepo.SaveChangesAsync();
            return NoContent();
        }

        [HttpPut("detentions/{id}")]
        [PeeVee.API.Attributes.PagePermission("Detention Report")]
        public async Task<IActionResult> UpdateDetention(int id, DetentionData data)
        {
            var existing = await _detentionRepo.GetByIdAsync(id);
            if (existing == null) return NotFound();

            existing.Date = data.Date;
            existing.LoomNo = data.LoomNo;
            existing.BeamKnotting = data.BeamKnotting;
            existing.BeamGaitting = data.BeamGaitting;
            existing.ReedChange = data.ReedChange;
            existing.Electrical = data.Electrical;
            existing.Maintenance = data.Maintenance;
            existing.ReKnotting = data.ReKnotting;
            existing.Other = data.Other;
            existing.Remarks = data.Remarks;
            existing.TotalDetention = (data.BeamKnotting ?? 0m) + (data.BeamGaitting ?? 0m) + (data.ReedChange ?? 0m) + 
                                     (data.Electrical ?? 0m) + (data.Maintenance ?? 0m) + (data.ReKnotting ?? 0m) + (data.Other ?? 0m);

            await _detentionRepo.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("detentions/{id}")]
        [PeeVee.API.Attributes.PagePermission("Detention Report")]
        public async Task<IActionResult> DeleteDetention(int id)
        {
            var existing = await _detentionRepo.GetByIdAsync(id);
            if (existing == null) return NotFound();

            _detentionRepo.Delete(existing);
            await _detentionRepo.SaveChangesAsync();
            return NoContent();
        }

        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  Machine Production Summary (Up-To-Date)
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€



        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  10. Sort RPM Report
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        [HttpGet("sort-rpm")]
        public async Task<ActionResult<SortRPMReportDto>> GetSortRPMReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate)
        {
            var spec = date.HasValue 
                ? new ProductionFilterSpecification(date, shift) 
                : new ProductionFilterSpecification(startDate, endDate, shift);

            var query = SpecificationEvaluator<DailyProduction>.GetQuery(_context.DailyProduction.AsQueryable(), spec);

            var sortGroups = await query
                .GroupBy(p => p.SortNo)
                .Select(g => new
                {
                    SortNo = g.Key,
                    AvgRPM = g.Average(p => (decimal)(p.RPM ?? 0)),
                    LoomCount = g.Select(p => p.LoomNo).Distinct().Count(),
                    TotalMeters = g.Sum(p => p.ProductionMeters ?? 0m),
                    AvgEfficiency = g.Average(p => p.Efficiency ?? 0m),
                    AvgPick = g.Average(p => p.ProductionPick ?? 0m)
                })
                .OrderByDescending(x => x.TotalMeters)
                .ToListAsync();

            var sortNos = sortGroups.Select(s => s.SortNo).Distinct().ToList();
            var sorts = await _context.SortMaster
                .Where(s => sortNos.Contains(s.SortNo))
                .ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            var result = sortGroups.Select(sg =>
            {
                var sort = !string.IsNullOrEmpty(sg.SortNo) && sortLookup.ContainsKey(sg.SortNo!) ? sortLookup[sg.SortNo!] : null;
                var targetRPM = 180.0m; // Default target
                var actualRPM = Math.Round(sg.AvgRPM, 1);
                return new SortRPMDto
                {
                    SortNo = sg.SortNo ?? "Unknown",
                    Description = sort?.Weave ?? sort?.Remarks ?? "",
                    Pick = Math.Round(sg.AvgPick, 0),
                    TargetRPM = targetRPM,
                    ActualRPM = actualRPM,
                    Variance = Math.Round(actualRPM - targetRPM, 1),
                    LoomCount = sg.LoomCount,
                    TotalMeters = Math.Round(sg.TotalMeters, 1),
                    Efficiency = Math.Round(sg.AvgEfficiency / 100.0m, 4)
                };
            }).ToList();

            return Ok(new SortRPMReportDto { Sorts = result });
        }



        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  12. Monthly Loom Report
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        [HttpGet("monthly-loom")]
        public async Task<ActionResult<MonthlyLoomReportDto>> GetMonthlyLoomReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate,
            [FromQuery] string? groupIds = null)
        {
            DateOnly monthStart;
            DateOnly monthEnd;

            if (startDate.HasValue && endDate.HasValue)
            {
                monthStart = startDate.Value;
                monthEnd = endDate.Value;
            }
            else
            {
                var targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
                monthStart = new DateOnly(targetDate.Year, targetDate.Month, 1);
                monthEnd = monthStart.AddMonths(1).AddDays(-1);
            }

            var query = _context.DailyProduction
                .Where(p => p.ProductionDate >= monthStart && p.ProductionDate <= monthEnd);

            if (!string.IsNullOrEmpty(shift))
                query = query.Where(p => p.ShiftName == shift);

            if (!string.IsNullOrEmpty(groupIds))
            {
                var groupIdsList = groupIds.Split(',').Select(int.Parse).ToList();
                var groups = await _context.LoomGroups
                    .Where(g => groupIdsList.Contains(g.GroupId))
                    .ToListAsync();
                var allFilteredLoomNos = groups
                    .SelectMany(g => ParseLoomRanges(g.LoomRanges))
                    .Select(n => n.ToString())
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);

                query = query.Where(p => allFilteredLoomNos.Contains(p.LoomNo));
            }

            var data = await query.ToListAsync();

            var loomGroups = data
                .GroupBy(p => p.LoomNo)
                .OrderBy(g => g.Key)
                .Select(g =>
                {
                    var dailyProd = g.GroupBy(p => p.ProductionDate)
                        .OrderBy(dg => dg.Key)
                        .Select(dg => new DailyProductionSummary
                        {
                            Date = dg.Key.ToString("yyyy-MM-dd"),
                            Production = Math.Round(dg.Sum(p => p.ProductionMeters ?? 0), 1),
                            Efficiency = dg.Any() ? Math.Round(dg.Average(p => p.Efficiency ?? 0), 2) : 0
                        })
                        .ToList();

                    return new MonthlyLoomItemDto
                    {
                        LoomNo = g.Key,
                        DailyProduction = dailyProd,
                        TotalProduction = Math.Round(dailyProd.Sum(d => d.Production), 1),
                        AverageEfficiency = dailyProd.Any() ? Math.Round(dailyProd.Average(d => d.Efficiency), 4) : 0
                    };
                })
                .ToList();

            // Mark highest/lowest
            if (loomGroups.Any())
            {
                var maxProd = loomGroups.Max(l => l.TotalProduction);
                var minProd = loomGroups.Min(l => l.TotalProduction);
                foreach (var loom in loomGroups)
                {
                    loom.IsHighest = loom.TotalProduction == maxProd;
                    loom.IsLowest = loom.TotalProduction == minProd;
                }
            }

            return Ok(new MonthlyLoomReportDto { Looms = loomGroups });
        }

        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  13. Major Detentions (Dynamic)
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        [HttpPost("major-detentions")]
        [PeeVee.API.Attributes.PagePermission("Group Wise Report")]
        public async Task<IActionResult> PostMajorDetentions([FromBody] MajorDetentionInputDto input)
        {
            if (input == null || input.Entries == null) return BadRequest("Invalid data");

            // Transaction to ensure atomicity
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var targetDate = input.Date;
                var shift = input.Shift;

                // 1. Clear existing entries for this Date/Shift
                // We clear entries based on the mode provided (Group vs LoomType)
                var isLoomTypeRequest = input.Mode == "loomType" || (string.IsNullOrEmpty(input.Mode) && input.Entries.Any(e => !string.IsNullOrEmpty(e.LoomType)));
                
                var existing = await _context.MajorDetentionEntries
                    .Where(d => d.Date == targetDate && d.Shift == shift)
                    .ToListAsync();
                
                if (isLoomTypeRequest)
                {
                    existing = existing.Where(d => !string.IsNullOrEmpty(d.LoomType)).ToList();
                }
                else
                {
                    existing = existing.Where(d => d.GroupId.HasValue).ToList();
                }

                _context.MajorDetentionEntries.RemoveRange(existing);
                await _context.SaveChangesAsync();

                // 2. Add new entries
                var newEntries = new List<MajorDetentionEntry>();
                foreach (var groupEntry in input.Entries)
                {
                    foreach (var det in groupEntry.Detentions)
                    {
                        if (det.Minutes > 0)
                        {
                            newEntries.Add(new MajorDetentionEntry
                            {
                                Date = targetDate,
                                Shift = shift,
                                GroupId = groupEntry.GroupId > 0 ? groupEntry.GroupId : null,
                                LoomType = groupEntry.LoomType,
                                DetentionReasonId = det.ReasonId,
                                Minutes = det.Minutes,
                                CreatedAt = DateTime.UtcNow
                            });
                        }
                    }
                }

                await _context.MajorDetentionEntries.AddRangeAsync(newEntries);
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return Ok(new { Message = "Saved successfully", Count = newEntries.Count });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, "Internal server error: " + ex.Message);
            }
        }


        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  Debug: Drop Tables
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        //  Debug: Fix Schema (Recreate Old Tables & Seed History)
        // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€



    }
}
