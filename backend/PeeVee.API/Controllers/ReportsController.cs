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

        // ─────────────────────────────────────────────
        //  Debug Endpoint (Remove in Production)
        // ─────────────────────────────────────────────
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

        // ─────────────────────────────────────────────
        //  1. Group-wise Report
        [HttpGet("group-wise")]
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
                
                // Use GroupBy to safely handle duplicate SortNo in SortMaster
                var sortLookup = sorts.Where(s => !string.IsNullOrEmpty(s.SortNo))
                                    .GroupBy(s => s.SortNo)
                                    .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);



                // Fetch Today's Data
                var todaySpec = new ProductionFilterSpecification(targetDate, null);
                var todayProdData = await _productionRepo.ListAsync(todaySpec);

                // Fetch MTD Data
                var mtdSpec = new ProductionFilterSpecification(startOfMonth, targetDate, null);
                var mtdProdData = await _productionRepo.ListAsync(mtdSpec);

                // Fetch Detention Data for Summary
                var todayDetentionSpec = new DetentionFilterSpecification(targetDate);
                var todayDetentions = await _detentionRepo.ListAsync(todayDetentionSpec);
                
                var mtdDetentionSpec = new DetentionFilterSpecification(null, startOfMonth, targetDate);
                var mtdDetentions = await _detentionRepo.ListAsync(mtdDetentionSpec);

                var result = new GroupWiseReportDto();

                // Fetch Detention Data Early for Loss Efficiency Calculation
                var detentionReasonsDict = await _context.DetentionReasons
                    .Where(r => r.IsActive)
                    .ToDictionaryAsync(r => r.Id, r => r);

                var majDetTodayTop = await _context.MajorDetentionEntries
                    .Where(d => d.Date == targetDate)
                    .ToListAsync();

                // Fetch Additional Info (date-only, not shift-specific)
                var additionalInfo = await _context.ReportAdditionalInfo
                    .Where(a => a.Date == targetDate)
                    .OrderByDescending(a => a.UpdatedAt)
                    .FirstOrDefaultAsync();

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
                var formulaNames = new[] { "AveragePick", "AverageEPI", "CalculatedProduction", "Efficiency", "LossEfficiency", "TotalMajorDetention", "TotalEfficiency" };
                var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, targetDate);

                var pickFormula = formulaMap["AveragePick"];
                var epiFormula = formulaMap["AverageEPI"];
                var calcProdFormula = formulaMap["CalculatedProduction"];
                var effFormula = formulaMap["Efficiency"];
                var lossEffFormula = formulaMap["LossEfficiency"];
                var totalMajDetFormula = formulaMap["TotalMajorDetention"];
                var totalEffFormula = formulaMap["TotalEfficiency"];

                foreach (var group in groups)
                {
                    // Parse Loom Ranges
                    var groupLoomNos = ParseLoomRanges(group.LoomRanges);

                    // Use TryParse to safely handle non-numeric LoomNo values in DailyProduction
                    var groupToday = todayProdData.Where(p => 
                        int.TryParse(p.LoomNo, out int lNo) && groupLoomNos.Contains(lNo)).ToList();
                    var groupMtd = mtdProdData.Where(p => 
                        int.TryParse(p.LoomNo, out int lNo) && groupLoomNos.Contains(lNo)).ToList();
                    
                    // Helper to get LoomStatus key - convert string LoomNo to int for matching
                    var GetStatusKey = (DailyProduction p) => new { LoomNo = int.Parse(p.LoomNo), Shift = p.ShiftName };
                    
                    // Helper to calc shift metrics
                    async Task<ShiftMetricsDto> CalcShiftMetricsAsync(string shiftName)
                    {
                        // Only consider looms where ProductionMeters > 0 (running)
                        var sData = groupToday.Where(p => p.ShiftName == shiftName && (p.ProductionMeters ?? 0) > 0).ToList();
                        
                        var actualProduction = sData.Sum(p => p.ProductionMeters ?? 0);
                        
                        var shiftCalcProd = 0.0;
                        
                        // Calculate Shift-specific Averages for the shift efficiency
                        var shiftAvgRpm = sData.Any() ? Math.Round(sData.Average(p => (double)(p.RPM ?? 0)), 2) : 0;
                        
                        var shiftTotalPick = sData.Sum(p => p.PPI ?? 0);
                        var shiftTotalEpi = sData.Sum(p => p.EPI ?? 0);
                        var loomsWithStatusCount = sData.Count(p => (p.PPI ?? 0) > 0 || (p.EPI ?? 0) > 0);
                        
                        var shiftPick = loomsWithStatusCount > 0 ? Math.Round(shiftTotalPick / loomsWithStatusCount, 2) : 0m;
                        var shiftEpi = loomsWithStatusCount > 0 ? Math.Round(shiftTotalEpi / loomsWithStatusCount, 2) : 0m;

                        var runningLoomCount = sData.Count;
                        if (calcProdFormula != null && shiftAvgRpm > 0 && shiftPick > 1.25m && runningLoomCount > 0)
                        {
                            shiftCalcProd = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                            {
                                { "AvgRPM", (double)shiftAvgRpm },
                                { "LoomCount", (double)runningLoomCount },
                                { "AvgPPI", (double)shiftPick }
                            });
                        }

                        var eff = 0m;
                        if (effFormula != null && shiftCalcProd > 0)
                        {
                            eff = (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                            {
                                { "Production", (double)actualProduction },
                                { "CalculatedProduction", shiftCalcProd }
                            });
                        }
                        
                        var shiftDetentions = majDetTodayTop.Where(d => d.GroupId == group.GroupId && d.Shift == shiftName).ToList();
                        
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

                    // FIX 1: todayPick/todayEpi — directly from DailyProduction
                    var todayTotalEpi = todayRunning.Sum(p => p.EPI ?? 0);
                    var todayTotalPick = todayRunning.Sum(p => p.PPI ?? 0);
                    int todayLoomsWithStatusCount = todayRunning.Count(p => (p.EPI ?? 0) > 0 || (p.PPI ?? 0) > 0);
                    
                    var todayEpi  = todayLoomsWithStatusCount > 0 ? Math.Round(todayTotalEpi  / todayLoomsWithStatusCount, 2) : 0m;
                    var todayPick = todayLoomsWithStatusCount > 0 ? Math.Round(todayTotalPick / todayLoomsWithStatusCount, 2) : 0m;

                    // MTD EPI/PPI directly from DailyProduction
                    var mtdTotalEpi = mtdRunning.Sum(p => p.EPI ?? 0);
                    var mtdTotalPick = mtdRunning.Sum(p => p.PPI ?? 0);
                    int mtdLoomsWithStatusCount = mtdRunning.Count(p => (p.EPI ?? 0) > 0 || (p.PPI ?? 0) > 0);

                    decimal mtdEpi = mtdLoomsWithStatusCount > 0 ? Math.Round(mtdTotalEpi / mtdLoomsWithStatusCount, 2) : 0m;
                    decimal mtdPick = mtdLoomsWithStatusCount > 0 ? Math.Round(mtdTotalPick / mtdLoomsWithStatusCount, 2) : 0m;

                    var todayAvgRpm = todayRunning.Any() ? Math.Round(todayRunning.Average(p => (double)(p.RPM ?? 0)), 2) : 0;
                    var mtdAvgRpm = mtdRunning.Any() ? Math.Round(mtdRunning.Average(p => (double)(p.RPM ?? 0)), 2) : 0;

                    var shiftA = await CalcShiftMetricsAsync("A");
                    var shiftB = await CalcShiftMetricsAsync("B");
                    var shiftC = await CalcShiftMetricsAsync("C");

                    var mtdCalcProdTotal = 0.0;
                    if (calcProdFormula != null && mtdAvgRpm > 0 && mtdPick > 1.25m)
                    {
                        mtdCalcProdTotal = _formulaService.Evaluate(calcProdFormula.Expression, new Dictionary<string, double>
                        {
                            { "AvgRPM", mtdAvgRpm },
                            { "LoomCount", mtdRunning.Count },
                            { "AvgPPI", (double)mtdPick }
                        });
                    }
                    
                    var mtdEff = 0m;
                    if (effFormula != null && mtdCalcProdTotal > 0)
                    {
                        mtdEff = (decimal)_formulaService.Evaluate(effFormula.Expression, new Dictionary<string, double>
                        {
                            { "Production", (double)mtdTotalMeters },
                            { "CalculatedProduction", mtdCalcProdTotal }
                        });
                    }
                    else
                    {
                        mtdEff = mtdCalcProdTotal > 0 ? (decimal)(((double)mtdTotalMeters / mtdCalcProdTotal) * 100) : 0m; // Fallback
                    }

                    var allShiftsArr = new[] { shiftA, shiftB, shiftC };
                    var runningShifts = allShiftsArr.Where(s => s.Production > 0 || (s.RPM > 0 && s.CalculatedProduction > 0)).ToList();

                    var todayActualProd = allShiftsArr.Sum(s => s.Production);
                    var todayCalcProdTotal = (double)allShiftsArr.Sum(s => s.CalculatedProduction);
                    
                    // Group Efficiency (Today) - Modified to be simple average of shift percentages as per Testing Report
                    var totalTodayEff = runningShifts.Any() ? runningShifts.Average(s => s.Efficiency) : 0m;

                    var totalTodayLossEff = runningShifts.Any() ? runningShifts.Average(s => s.LossEfficiency) : 0m;
                    totalTodayEff += totalTodayLossEff;
                    totalTodayEff = Math.Round(totalTodayEff, 2);
                    
                    // For MTD Average Efficiency, we should ideally sum total production and total loss efficiency
                    // But for simplicity and consistency with the UI's expectation of "Average", we can use the same logic if MTD shift metrics were available.
                    // However, GetGroupWiseReport only has shift metrics for "Today".
                    // So for MTD, we'll use mtdEff + an estimated MTD loss efficiency if needed, 
                    // or just mtdEff if the user only wanted "Today" to match.
                    // Re-reading: "Average Eff. has to be calculated using total instead of Efficiency"
                    // I will calculate a group-level MTD Loss Efficiency if possible.
                    
                    var groupMtdDetentions = await _context.MajorDetentionEntries
                        .Where(d => d.GroupId == group.GroupId && d.Date >= startOfMonth && d.Date <= targetDate)
                        .ToListAsync();
                    
                    var mtdDetentionMins = groupMtdDetentions
                        .Where(d => detentionReasonsDict.ContainsKey(d.DetentionReasonId) && !detentionReasonsDict[d.DetentionReasonId].ExcludeFromTotal)
                        .Sum(d => d.Minutes);

                    var mtdLossEff = 0m;
                    if (lossEffFormula != null && mtdDetentionMins > 0)
                    {
                        mtdLossEff = (decimal)_formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double>
                        {
                            { "Minutes", (double)mtdDetentionMins }
                        });
                    }
                    
                    var totalMtdEff = mtdEff + mtdLossEff;
                    if (totalEffFormula != null)
                    {
                        totalMtdEff = (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double>
                        {
                            { "Efficiency", (double)mtdEff },
                            { "LossEfficiency", (double)mtdLossEff }
                        });
                    }

                    // FIX 4: Avg EPI/Pick - Shift-wise aggregation
                    var avgEpiToday = runningShifts.Any() ? Math.Round(runningShifts.Average(s => s.EPI), 2) : 0m;
                    var avgPickToday = runningShifts.Any() ? Math.Round(runningShifts.Average(s => s.Pick), 2) : 0m;
                    var avgRpmToday = runningShifts.Any(s => s.RPM > 0) ? Math.Round(runningShifts.Where(s => s.RPM > 0).Average(s => (double)s.RPM), 2) : 0.0;

                    result.Groups.Add(new GroupProductionDto
                    {
                        GroupId = group.GroupId,
                        GroupName = group.GroupName,
                        LoomRanges = group.LoomRanges,
                        ShiftA = shiftA,
                        ShiftB = shiftB,
                        ShiftC = shiftC,
                        TotalMeters = new MetricPairDto { Today = todayActualProd, UpToDate = mtdTotalMeters },
                        AverageEfficiency = new MetricPairDto { Today = Math.Round(totalTodayEff, 2), UpToDate = Math.Round(totalMtdEff, 2) },
                        AvgEPI = new MetricPairDto { Today = avgEpiToday, UpToDate = mtdEpi },
                        AvgPick = new MetricPairDto { Today = avgPickToday, UpToDate = mtdPick },
                        AvgRPM = new MetricPairDto { Today = (decimal)avgRpmToday, UpToDate = (decimal)mtdAvgRpm }
                    });
                }

                // FIX 5: Shift Summary — compute efficiency as AVERAGE of groups for Today
                foreach (var s in new[] { "A", "B", "C" })
                {
                    var sToday = todayProdData.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();
                    var sMtd   = mtdProdData.Where(p => p.ShiftName == s && (p.ProductionMeters ?? 0) > 0).ToList();

                    var sActualToday = sToday.Sum(p => p.ProductionMeters ?? 0);
                    var sActualMtd   = sMtd.Sum(p => p.ProductionMeters ?? 0);

                    // Today efficiency: Weighted Average of all groups for this shift as per spreadsheet logic
                    var sWeightedEffRaw = result.Groups.Sum(g => {
                        var metrics = (s == "A") ? g.ShiftA : (s == "B") ? g.ShiftB : g.ShiftC;
                        return metrics.RunningLooms * metrics.Efficiency;
                    });
                    var sTotalRunningLooms = result.Groups.Sum(g => {
                        var metrics = (s == "A") ? g.ShiftA : (s == "B") ? g.ShiftB : g.ShiftC;
                        return metrics.RunningLooms;
                    });
                    var sEffToday = sTotalRunningLooms > 0 
                        ? Math.Round(sWeightedEffRaw / sTotalRunningLooms, 2, MidpointRounding.AwayFromZero)
                        : 0m;

                    // --- MTD efficiency (Aggregate remains as fallback as shift-wise MTD not stored per group) ---
                    var sRpmMtd = sMtd.Any()
                        ? sMtd.Average(p => (double)(p.RPM ?? 0)) : 0.0;

                    decimal sPickSumMtd = sMtd.Sum(p => p.PPI ?? 0);
                    int sPickCountMtd = sMtd.Count(p => (p.PPI ?? 0) > 0);
                    var sPickMtd = sPickCountMtd > 0 ? (double)(sPickSumMtd / sPickCountMtd) : 0.0;

                    var sCalcMtd = 0.0;
                    if (calcProdFormula != null && sRpmMtd > 0 && sPickMtd > 1.25 && sMtd.Count > 0)
                        sCalcMtd = _formulaService.Evaluate(calcProdFormula.Expression,
                            new Dictionary<string, double> { { "AvgRPM", sRpmMtd }, { "LoomCount", (double)sMtd.Count }, { "AvgPPI", sPickMtd } });

                    var sEffMtd = 0m;
                    if (effFormula != null && sCalcMtd > 0)
                        sEffMtd = Math.Round((decimal)_formulaService.Evaluate(effFormula.Expression,
                            new Dictionary<string, double> { { "Production", (double)sActualMtd }, { "CalculatedProduction", sCalcMtd } }), 2, MidpointRounding.AwayFromZero);
                    else if (sCalcMtd > 0)
                        sEffMtd = Math.Round((decimal)(((double)sActualMtd / sCalcMtd) * 100), 2, MidpointRounding.AwayFromZero);

                    result.ShiftSummary.Add(new ShiftSummaryDto
                    {
                        Shift = s,
                        Production = new MetricPairDto { Today = sActualToday, UpToDate = sActualMtd },
                        Efficiency = new MetricPairDto { Today = sEffToday, UpToDate = sEffMtd }
                    });
                }

                // Plant Averages - Filter by ProductionMeters > 0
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

                // Weighted calculations for Pick, EPI, and RPM based on total 3-shift production volume contribution
                decimal plantTotalRunToday = (decimal)result.Groups.Sum(g => g.ShiftA.RunningLooms + g.ShiftB.RunningLooms + g.ShiftC.RunningLooms);
                decimal plantTotalRunMtd = (decimal)mtdRunningData.Count; // MTD remains aggregate count for now

                var plantAvgPickToday = plantTotalRunToday > 0 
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
                var totalPickToday = (decimal)await _formulaService.EvaluateAsync("TotalPick", targetDate, new Dictionary<string, double> 
                {
                    { "Production", (double)plantTotalProdToday },
                    { "AvgPick", (double)simpleAvgPickToday }
                });
                
                var totalPickMtd = (decimal)await _formulaService.EvaluateAsync("TotalPick", targetDate, new Dictionary<string, double> 
                {
                    { "Production", (double)plantTotalProdMtd },
                    { "AvgPick", (double)plantAvgPickMtd }
                });

                result.PlantAvg = new PlantAvgDto
                {
                    AvgPick = new MetricPairDto { Today = (decimal)Math.Round(plantAvgPickToday, 2, MidpointRounding.AwayFromZero), UpToDate = (decimal)plantAvgPickMtd },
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

                // Major Detentions (Manual Entry)
                // Major Detentions (Dynamic)
                // Helper to format minutes to HH:MM
                string FormatStopMinutes(decimal totalMins)
                {
                    var roundedMins = Math.Round(totalMins, MidpointRounding.AwayFromZero);
                    return roundedMins.ToString("0");
                }

                // Fetch the Detention Calculation Formula from the Master
                var detentionFormula = await _formulaService.GetEffectiveFormulaAsync("MajorDetentionCalculation", targetDate);


                var majDetQuery = _context.MajorDetentionEntries
                    .Include(d => d.Reason)
                    .AsQueryable();
                    
                if (!string.IsNullOrEmpty(shift) && shift != "All")
                    majDetQuery = majDetQuery.Where(d => d.Shift == shift);

                var majDetToday = await majDetQuery
                    .Where(d => d.Date == targetDate)
                    .ToListAsync();

                var majDetMtd = await majDetQuery
                    .Where(d => d.Date >= startOfMonth && d.Date <= targetDate)
                    .ToListAsync();
                
                var distinctReasons = await _context.DetentionReasons
                    .Where(r => r.IsActive)
                    .OrderBy(r => r.Sequence)
                    .ToListAsync();

                // Get all Loom Groups to determine counts
                var allDbGroups = await _context.LoomGroups.ToListAsync();
                
                int totalLoomsCount = 0;
                foreach (var g in allDbGroups)
                {
                    var gRanges = g.LoomRanges?.Split(',')
                        .SelectMany(part =>
                        {
                            if (part.Contains('-'))
                            {
                                var bounds = part.Split('-');
                                if (bounds.Length == 2 && int.TryParse(bounds[0], out int start) && int.TryParse(bounds[1], out int end))
                                {
                                    return Enumerable.Range(start, end - start + 1);
                                }
                            }
                            else if (int.TryParse(part, out int val))
                            {
                                return new[] { val };
                            }
                            return Enumerable.Empty<int>();
                        }).ToList() ?? new List<int>();
                    totalLoomsCount += gRanges.Count;
                }
                if (totalLoomsCount == 0) totalLoomsCount = await _context.LoomMaster.CountAsync();
                
                // ── Detentions (Global by Group, distributed proportionally) ──
                // The user wants: For a given group, sum ALL detention minutes.
                // Apply the formula using that total sum and the group's looms.
                // Then distribute those calculated points back to individual reasons based on their share of the raw minutes.
                
                var groupReasonMinsToday = new Dictionary<int, Dictionary<int, decimal>>(); // GroupId -> ReasonId -> Mins
                var groupReasonMinsMtd = new Dictionary<int, Dictionary<int, decimal>>();
                
                foreach (var group in allDbGroups)
                {
                    groupReasonMinsToday[group.GroupId] = new Dictionary<int, decimal>();
                    groupReasonMinsMtd[group.GroupId] = new Dictionary<int, decimal>();
                    
                    foreach(var reason in distinctReasons)
                    {
                        groupReasonMinsToday[group.GroupId][reason.Id] = (decimal)majDetToday
                            .Where(d => d.DetentionReasonId == reason.Id && d.GroupId == group.GroupId)
                            .Sum(d => d.Minutes);
                            
                        groupReasonMinsMtd[group.GroupId][reason.Id] = (decimal)majDetMtd
                            .Where(d => d.DetentionReasonId == reason.Id && d.GroupId == group.GroupId)
                            .Sum(d => d.Minutes);
                    }
                }
                
                var reasonTotalPointsToday = new Dictionary<int, decimal>();
                var reasonTotalPointsMtd = new Dictionary<int, decimal>();
                
                foreach (var reason in distinctReasons)
                {
                    reasonTotalPointsToday[reason.Id] = 0;
                    reasonTotalPointsMtd[reason.Id] = 0;
                }
                
                foreach (var group in allDbGroups)
                {
                    var groupLoomRanges = group.LoomRanges?.Split(',')
                        .SelectMany(part =>
                        {
                            if (part.Contains('-'))
                            {
                                var bounds = part.Split('-');
                                if (bounds.Length == 2 && int.TryParse(bounds[0], out int start) && int.TryParse(bounds[1], out int end))
                                {
                                    return Enumerable.Range(start, end - start + 1);
                                }
                            }
                            else if (int.TryParse(part, out int val))
                            {
                                return new[] { val };
                            }
                            return Enumerable.Empty<int>();
                        }).ToList() ?? new List<int>();
                        
                    int numberOfLoomsInGroup = groupLoomRanges.Count;
                    
                    var totalingReasonIds = distinctReasons.Where(r => !r.ExcludeFromTotal).Select(r => r.Id).ToList();
                    var excludedReasonIds = distinctReasons.Where(r => r.ExcludeFromTotal).Select(r => r.Id).ToList();

                    decimal totalGroupMinsToday = groupReasonMinsToday[group.GroupId]
                        .Where(kvp => totalingReasonIds.Contains(kvp.Key))
                        .Sum(kvp => kvp.Value);
                        
                    decimal totalGroupMinsMtd = groupReasonMinsMtd[group.GroupId]
                        .Where(kvp => totalingReasonIds.Contains(kvp.Key))
                        .Sum(kvp => kvp.Value);
                    
                    // Apply formula ONLY to the TOTAL group minutes of totaling reasons
                    decimal groupPointsToday = 0;
                    decimal groupPointsMtd = 0;
                    
                    if (detentionFormula != null && totalLoomsCount > 0)
                    {
                        if (totalGroupMinsToday > 0)
                            groupPointsToday = (decimal)_formulaService.Evaluate(detentionFormula.Expression, new Dictionary<string, double> {
                                { "SumOfMinutes", (double)totalGroupMinsToday },
                                { "NumberOfLoomsInGroup", numberOfLoomsInGroup },
                                { "TotalNumberOfLooms", totalLoomsCount }
                            });
                            
                        if (totalGroupMinsMtd > 0)
                            groupPointsMtd = (decimal)_formulaService.Evaluate(detentionFormula.Expression, new Dictionary<string, double> {
                                { "SumOfMinutes", (double)totalGroupMinsMtd },
                                { "NumberOfLoomsInGroup", numberOfLoomsInGroup },
                                { "TotalNumberOfLooms", totalLoomsCount }
                            });
                    }
                    else
                    {
                        groupPointsToday = totalGroupMinsToday;
                        groupPointsMtd = totalGroupMinsMtd;
                    }
                    
                    // Distribute proportionately back to the totaling reasons
                    foreach(var reasonId in totalingReasonIds)
                    {
                        decimal rMinsToday = groupReasonMinsToday[group.GroupId][reasonId];
                        decimal rMinsMtd = groupReasonMinsMtd[group.GroupId][reasonId];
                        
                        if (totalGroupMinsToday > 0)
                            reasonTotalPointsToday[reasonId] += groupPointsToday * (rMinsToday / totalGroupMinsToday);
                            
                        if (totalGroupMinsMtd > 0)
                            reasonTotalPointsMtd[reasonId] += groupPointsMtd * (rMinsMtd / totalGroupMinsMtd);
                    }

                    // For excluded reasons, just add raw sums (just add and show sum)
                    foreach(var reasonId in excludedReasonIds)
                    {
                        reasonTotalPointsToday[reasonId] += groupReasonMinsToday[group.GroupId][reasonId];
                        reasonTotalPointsMtd[reasonId] += groupReasonMinsMtd[group.GroupId][reasonId];
                    }
                }
                
                // Apply Largest Remainder Method to ensure exact Total matching
                var includedReasons = distinctReasons.Where(r => !r.ExcludeFromTotal).ToList();

                // Today Apportionment
                decimal exactTotalToday = includedReasons.Sum(r => reasonTotalPointsToday[r.Id]);
                int targetIntegerTotalToday = (int)Math.Round(exactTotalToday, MidpointRounding.AwayFromZero);

                var apportionedToday = new Dictionary<int, int>();
                var remaindersToday = new List<(int ReasonId, decimal Remainder)>();
                int currentIntSumToday = 0;

                foreach(var r in includedReasons) {
                    decimal exact = reasonTotalPointsToday[r.Id];
                    int floor = (int)Math.Floor(exact);
                    apportionedToday[r.Id] = floor;
                    currentIntSumToday += floor;
                    remaindersToday.Add((r.Id, exact - floor));
                }

                int diffToday = targetIntegerTotalToday - currentIntSumToday;
                var sortedRemaindersToday = remaindersToday.OrderByDescending(x => x.Remainder).ToList();

                for(int i = 0; i < diffToday && i < sortedRemaindersToday.Count; i++) {
                    apportionedToday[sortedRemaindersToday[i].ReasonId] += 1;
                }

                // MTD Apportionment
                decimal exactTotalMtd = includedReasons.Sum(r => reasonTotalPointsMtd[r.Id]);
                int targetIntegerTotalMtd = (int)Math.Round(exactTotalMtd, MidpointRounding.AwayFromZero);

                var apportionedMtd = new Dictionary<int, int>();
                var remaindersMtd = new List<(int ReasonId, decimal Remainder)>();
                int currentIntSumMtd = 0;

                foreach(var r in includedReasons) {
                    decimal exact = reasonTotalPointsMtd[r.Id];
                    int floor = (int)Math.Floor(exact);
                    apportionedMtd[r.Id] = floor;
                    currentIntSumMtd += floor;
                    remaindersMtd.Add((r.Id, exact - floor));
                }

                int diffMtd = targetIntegerTotalMtd - currentIntSumMtd;
                var sortedRemaindersMtd = remaindersMtd.OrderByDescending(x => x.Remainder).ToList();

                for(int i = 0; i < diffMtd && i < sortedRemaindersMtd.Count; i++) {
                    apportionedMtd[sortedRemaindersMtd[i].ReasonId] += 1;
                }

                foreach (var reason in distinctReasons)
                {
                     int finalTodayMins = reason.ExcludeFromTotal ? (int)Math.Round(reasonTotalPointsToday[reason.Id], MidpointRounding.AwayFromZero) : apportionedToday[reason.Id];
                     int finalMtdMins = reason.ExcludeFromTotal ? (int)Math.Round(reasonTotalPointsMtd[reason.Id], MidpointRounding.AwayFromZero) : apportionedMtd[reason.Id];

                     result.MajorDetentions.Add(new DetentionSummaryMetricDto
                     {
                         Reason = reason.ReasonName,
                         Today = FormatStopMinutes((decimal)finalTodayMins),
                         UpToDate = FormatStopMinutes((decimal)finalMtdMins),
                         ExcludeFromTotal = reason.ExcludeFromTotal
                     });
                }

                return Ok(result);
            }
            catch (Exception ex)
            {
                // Detailed logging to help identify why it crashes on IIS
                Console.WriteLine($"[ReportsController] GetGroupWiseReport ERROR: {ex.Message}");
                Console.WriteLine($"[ReportsController] Stack Trace: {ex.StackTrace}");
                
                return StatusCode(500, new 
                { 
                    message = "An error occurred while generating the report. Please contact support.",
                    error = ex.Message,
                    detail = ex.InnerException?.Message
                });
            }
        }
        [HttpPost("additional-info")]
        [PeeVee.API.Attributes.PagePermission("Group Wise Report")]
        public async Task<IActionResult> SaveAdditionalInfo([FromBody] ReportAdditionalInfo input)
        {
            try
            {
                // Store by date only (not shift-specific)
                var existing = await _context.ReportAdditionalInfo
                    .FirstOrDefaultAsync(a => a.Date == input.Date);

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
                    var newInfo = new ReportAdditionalInfo
                    {
                        Date = input.Date,
                        Remarks = input.Remarks,
                        PlantUnitToday = input.PlantUnitToday,
                        PlantUnitUpToDate = input.PlantUnitUpToDate,
                        UpdatedAt = DateTime.UtcNow
                    };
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

        // ─────────────────────────────────────────────
        //  2. E-Shed & Jacquard Report
        //  Groups by LoomType from LoomMaster (Using GroupWise DTO structure)
        // ─────────────────────────────────────────────
        [HttpGet("e-shed-jacquard")]
        // [PeeVee.API.Attributes.PagePermission("E-Shed & Jacquard Report")]
        public async Task<ActionResult<GroupWiseReportDto>> GetEShedJacquardReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] string? frame,
            [FromQuery] string? sort)
        {
            try
            {
            var targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var startOfMonth = new DateOnly(targetDate.Year, targetDate.Month, 1);
            
            // Fetch Loom Master to get Types
            // Apply Frame filter to Loom Master if provided
            var loomsQuery = _context.LoomMaster.AsQueryable();
            if (!string.IsNullOrEmpty(frame))
            {
                loomsQuery = loomsQuery.Where(l => l.LoomNo == frame);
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
            if (!string.IsNullOrEmpty(frame))
            {
                todayProdData = todayProdData.Where(p => p.LoomNo == frame).ToList();
                mtdProdData = mtdProdData.Where(p => p.LoomNo == frame).ToList();
            }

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
            
            var mtdDetentionSpec = new DetentionFilterSpecification(null, startOfMonth, targetDate);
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
            var formulaNames = new[] { "AveragePick", "AverageEPI", "Efficiency", "CalculatedProduction", "LossEfficiency", "TotalMajorDetention", "TotalEfficiency", "MajorDetentionCalculation" };
            var formulaMap = await _formulaService.GetEffectiveFormulasAsync(formulaNames, targetDate);
            
            var pickFormula = formulaMap["AveragePick"];
            var epiFormula = formulaMap["AverageEPI"];
            var effFormula = formulaMap["Efficiency"];
            var calcProdFormula = formulaMap["CalculatedProduction"];
            var lossEffFormula = formulaMap["LossEfficiency"];
            var totalMajDetFormula = formulaMap["TotalMajorDetention"];
            var totalEffFormula = formulaMap["TotalEfficiency"];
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

            // Create "Groups" based on Loom Types
            foreach (var type in loomTypes)
            {
                var typeLoomNos = looms.Where(l => (l.LoomType ?? "Other") == type).Select(l => l.LoomNo).ToList();
                
                // For LoomType mapping, we don't need groupIdsForType anymore in E-Shed
                // We will directly query the LoomType string in the loop
                
                var groupToday = todayProdData.Where(p => typeLoomNos.Contains(p.LoomNo)).ToList();
                var groupMtd = mtdProdData.Where(p => typeLoomNos.Contains(p.LoomNo)).ToList();

                // Reuse logic for E-Shed shift metrics
                  async Task<ShiftMetricsDto> CalcShiftMetrics(string shiftName)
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

                var shiftA_E = await CalcShiftMetrics("A");
                var shiftB_E = await CalcShiftMetrics("B");
                var shiftC_E = await CalcShiftMetrics("C");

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

                // ── Detentions (Per Group) ──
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
                    var avgSpeed = combined.Any(p => (p.ProductionMeters ?? 0) > 0) ? combined.Where(p => (p.ProductionMeters ?? 0) > 0).Average(p => (decimal)(p.RPM ?? 0)) : 0;

                    groupSortProduction.Add(new SortProductionItemDto
                    {
                        SortName = sortNo!,
                        AvgSpeed = Math.Round(avgSpeed, 0),
                        TodayMeters = Math.Round(sTodayData.Sum(p => p.ProductionMeters ?? 0), 1),
                        UpToDateMeters = Math.Round(sMtdData.Sum(p => p.ProductionMeters ?? 0), 1)
                    });
                }

                string rangeStr; 
                // Create a simplified range string or count
                if (typeLoomNos.Any())
                    rangeStr = $"{typeLoomNos.Count} Looms";
                else 
                    rangeStr = "0 Looms";

                var todayAvgRpm_E = todayRunning.Any() ? Math.Round(todayRunning.Average(p => (double)(p.RPM ?? 0)), 2) : 0;
                // mtdAvgRpm already declared

                // Standardized MTD Loss Efficiency
                var mtdLossEff = 0m;
                if (lossEffFormula != null && totalGroupMinsMtd > 0)
                {
                    mtdLossEff = (decimal)_formulaService.Evaluate(lossEffFormula.Expression, new Dictionary<string, double>
                    {
                        { "Minutes", (double)totalGroupMinsMtd }
                    });
                }

                var totalMtdEff = mtdEff + mtdLossEff;
                if (totalEffFormula != null)
                {
                    totalMtdEff = (decimal)_formulaService.Evaluate(totalEffFormula.Expression, new Dictionary<string, double>
                    {
                        { "Efficiency", (double)mtdEff },
                        { "LossEfficiency", (double)mtdLossEff }
                    });
                }
                totalMtdEff = Math.Round(totalMtdEff, 2);

                result.Groups.Add(new GroupProductionDto
                {
                    GroupId = 0, // No ID for dynamic types
                    GroupName = type,
                    LoomRanges = rangeStr,
                    ShiftA = shiftA_E,
                    ShiftB = shiftB_E,
                    ShiftC = shiftC_E,
                    TotalMeters = new MetricPairDto { Today = todayActualProd_E, UpToDate = mtdTotalMeters },
                    AverageEfficiency = new MetricPairDto { Today = totalTodayEff, UpToDate = totalMtdEff },
                    AvgEPI = new MetricPairDto { Today = todayEpi, UpToDate = mtdEpi },
                    AvgPick = new MetricPairDto { Today = todayPick, UpToDate = mtdPick },
                    AvgRPM = new MetricPairDto { Today = (decimal)todayAvgRpm_E, UpToDate = (decimal)mtdAvgRpm },
                    Detentions = groupDetentions,
                    SortProduction = groupSortProduction.OrderByDescending(s => s.TodayMeters).ThenByDescending(s => s.UpToDateMeters).ToList()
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
                    return metrics.RunningLooms * metrics.Efficiency;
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
                        UpToDate = sMtd.Any(p => (p.Efficiency ?? 0) > 0) ? Math.Round(sMtd.Where(p => (p.Efficiency ?? 0) > 0).Average(p => (decimal)(p.Efficiency ?? 0)), 2, MidpointRounding.AwayFromZero) : 0
                    }
                });
            }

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
            var totalPickToday = (decimal)await _formulaService.EvaluateAsync("TotalPick", targetDate, new Dictionary<string, double> 
            {
                { "Production", (double)plantTotalProdToday },
                { "AvgPick", (double)simpleAvgPickToday }
            });
            
            var totalPickMtd = (decimal)await _formulaService.EvaluateAsync("TotalPick", targetDate, new Dictionary<string, double> 
            {
                { "Production", (double)plantTotalProdMtd },
                { "AvgPick", (double)plantAvgPickMtd }
            });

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

        // ─────────────────────────────────────────────
        //  3. Knotting & Gaitting Report
        //  Derived from StopMinutes in DailyProduction. 
        //  Looms with beam changes (different BeamNo across records) 
        //  = Knotting; other stops = Gaitting.
        // ─────────────────────────────────────────────
        // ─────────────────────────────────────────────
        //  3. Knotting & Gaitting Report
        //  Source: KnottingGaittingData Table
        // ─────────────────────────────────────────────
        [HttpGet("knotting-gaitting")]
        [PeeVee.API.Attributes.PagePermission("Knotting & Gaitting Report")]
        public async Task<ActionResult<IEnumerable<KnottingGaittingData>>> GetKnottingGaittingReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate)
        {
            var spec = date.HasValue 
                ? new KnottingGaittingFilterSpecification(date, shift) 
                : new KnottingGaittingFilterSpecification(null, shift, startDate, endDate);
            
            var result = await _knottingRepo.ListAsync(spec);
            return Ok(result);
        }

        // ─────────────────────────────────────────────
        //  4. Sizing & Warping Production (Machine-wise)
        //  Source: MachineProductionData Table
        // ─────────────────────────────────────────────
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
        // ─────────────────────────────────────────────
        [HttpGet("sort-production")]
        [PeeVee.API.Attributes.PagePermission("Sort Production Report")]
        public async Task<ActionResult<SortProductionReportDto>> GetSortProductionReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate,
            [FromQuery] string? sortNo)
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
        
        //─────────────────────────────────────────────
        //  7. Sort Wise Production Report
        //  Groups production data by Sort with detailed metrics
        //─────────────────────────────────────────────
        [HttpGet("sort-wise-production")]
        [PeeVee.API.Attributes.PagePermission("Sort Wise Production Report")]
        public async Task<ActionResult<SortWiseProductionReportDto>> GetSortWiseProductionReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate)
        {
            try
            {
                var spec = date.HasValue 
                    ? new ProductionFilterSpecification(date, shift) 
                    : new ProductionFilterSpecification(startDate, endDate, shift);
        
                var query = SpecificationEvaluator<DailyProduction>.GetQuery(_context.DailyProduction.AsQueryable(), spec);
                        
                // Get today's data
                var todayQuery = date.HasValue 
                    ? SpecificationEvaluator<DailyProduction>.GetQuery(_context.DailyProduction.AsQueryable(), new ProductionFilterSpecification(date, shift))
                    : SpecificationEvaluator<DailyProduction>.GetQuery(_context.DailyProduction.AsQueryable(), new ProductionFilterSpecification(date, shift));
                        
                // Get MTD data (from start of month to target date)
                DateOnly targetDate = date ?? endDate ?? DateOnly.FromDateTime(DateTime.UtcNow);
                DateOnly startOfMonth = new DateOnly(targetDate.Year, targetDate.Month, 1);
                        
                var mtdSpec = new ProductionFilterSpecification(startOfMonth, targetDate, shift);
                var mtdQuery = SpecificationEvaluator<DailyProduction>.GetQuery(_context.DailyProduction.AsQueryable(), mtdSpec);
        
                // Get today's production data
                var todayData = await todayQuery.ToListAsync();
                        
                // Get MTD production data
                var mtdData = await mtdQuery.ToListAsync();
                        
                // Group by SortNo for today
                var todayGroups = todayData
                    .Where(p => !string.IsNullOrEmpty(p.SortNo))
                    .GroupBy(p => p.SortNo!)
                    .Select(g => new
                    {
                        SortNo = g.Key,
                        TodayMeters = g.Sum(p => p.ProductionMeters ?? 0),
                        AvgRPM = g.Any(p => (p.RPM ?? 0) > 0) ? g.Where(p => (p.RPM ?? 0) > 0).Average(p => (decimal)(p.RPM ?? 0)) : 0m
                    })
                    .ToList();
        
                // Group by SortNo for MTD
                var mtdGroups = mtdData
                    .Where(p => !string.IsNullOrEmpty(p.SortNo))
                    .GroupBy(p => p.SortNo!)
                    .Select(g => new
                    {
                        SortNo = g.Key,
                        UpToDateMeters = g.Sum(p => p.ProductionMeters ?? 0)
                    })
                    .ToList();
        
                // Get sort master data for descriptions
                var sortNos = todayGroups.Select(g => g.SortNo)
                    .Concat(mtdGroups.Select(g => g.SortNo))
                    .Distinct()
                    .ToList();
                        
                var sortMasters = await _context.SortMaster
                    .Where(s => sortNos.Contains(s.SortNo))
                    .ToListAsync();
                        
                var sortLookup = sortMasters.ToDictionary(s => s.SortNo, s => s);
        
                // Combine the data
                var result = new List<SortWiseProductionItemDto>();
                        
                foreach (var sortNo in sortNos.OrderBy(s => s))
                {
                    var todayGroup = todayGroups.FirstOrDefault(g => g.SortNo == sortNo);
                    var mtdGroup = mtdGroups.FirstOrDefault(g => g.SortNo == sortNo);
                    var sortMaster = sortLookup.ContainsKey(sortNo) ? sortLookup[sortNo] : null;
                            
                    var item = new SortWiseProductionItemDto
                    {
                        SortName = sortNo,
                        AvgSpeed = Math.Round(todayGroup?.AvgRPM ?? 0, 0),
                        TodayMeters = Math.Round(todayGroup?.TodayMeters ?? 0, 1),
                        UpToDateMeters = Math.Round(mtdGroup?.UpToDateMeters ?? 0, 1)
                    };
                            
                    result.Add(item);
                }
        
                // Calculate totals
                var totalTodayMeters = result.Sum(r => r.TodayMeters);
                var totalUpToDateMeters = result.Sum(r => r.UpToDateMeters);
        
                return Ok(new SortWiseProductionReportDto
                {
                    Data = result,
                    TotalTodayMeters = Math.Round(totalTodayMeters, 1),
                    TotalUpToDateMeters = Math.Round(totalUpToDateMeters, 1)
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        //─────────────────────────────────────────────
        //  7b. Shift-wise RPM Report
        //  Displays shift-wise production data with RPM and efficiency metrics
        //─────────────────────────────────────────────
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
        
        // ─────────────────────────────────────────────
        //  8. Reed Space Reports
        //  Groups loom data by reed space dimensions
        // ─────────────────────────────────────────────
        [HttpGet("reed-space")]
        [PeeVee.API.Attributes.PagePermission("Reed Space Reports")]
        public async Task<ActionResult<ReedSpaceReportDto>> GetReedSpaceReport()
        {
            var looms = await _context.LoomMaster.ToListAsync();
            var sorts = await _context.SortMaster.ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            // Get active loom numbers from recent production data (last 7 days)
            var recentDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-7));
            var activeLooms = await _context.DailyProduction
                .Where(p => p.ProductionDate >= recentDate)
                .Select(p => p.LoomNo)
                .Distinct()
                .ToListAsync();
            var activeLoomSet = new HashSet<string>(activeLooms);

            // Get current sort assignments from most recent production
            var loomSorts = await _context.DailyProduction
                .GroupBy(p => p.LoomNo)
                .Select(g => new { LoomNo = g.Key, SortNo = g.OrderByDescending(p => p.ProductionDate).First().SortNo })
                .ToListAsync();
            var loomSortLookup = loomSorts.ToDictionary(x => x.LoomNo, x => x.SortNo ?? "");

            var result = new ReedSpaceReportDto();
            int id = 1;

            var loomsData = new List<ReedSpaceLoomDto>();

            foreach (var loom in looms.OrderBy(l => l.LoomNo))
            {
                var sortNo = loomSortLookup.ContainsKey(loom.LoomNo) ? loomSortLookup[loom.LoomNo] : "";
                var sort = !string.IsNullOrEmpty(sortNo) && sortLookup.ContainsKey(sortNo) ? sortLookup[sortNo] : null;

                decimal reedSpaceRaw = 0m;
                if (sort != null && !string.IsNullOrEmpty(sort.ReedSpace))
                {
                    decimal.TryParse(sort.ReedSpace.Replace("cm", "").Replace("\"", "").Trim(), out reedSpaceRaw);
                }

                decimal widthRaw = 0m;
                if (!string.IsNullOrEmpty(loom.LoomWidth))
                {
                    decimal.TryParse(loom.LoomWidth.Replace("\"", "").Replace("cm", "").Trim(), out widthRaw);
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

            // Classification by Loom Width
            // 190 cm machines (Standard raw width around 190)
            var summary190 = loomsData
                .Where(l => l.WidthInch > 0 && l.WidthInch <= 200)
                .GroupBy(l => l.ReedSpace)
                .OrderBy(g => g.Key)
                .Select(g => new ReedSpaceSummaryDto {
                    ReedSpace = g.Key,
                    LoomWidth = string.Join(", ", g.Select(x => x.WidthInch).Distinct().OrderBy(x => x).Select(x => x.ToString("0") + " cm")),
                    LoomNos = string.Join(", ", g.OrderBy(x => x.LoomNo).Select(x => x.LoomNo)),
                    RunningLoomNos = string.Join(", ", g.Where(x => x.Status == "Running").OrderBy(x => x.LoomNo).Select(x => x.LoomNo)),
                    Count = g.Count()
                }).ToList();
            result.Summary190cm = summary190;

            // 210 cm machines (Standard raw width around 210)
            var summary210 = loomsData
                .Where(l => l.WidthInch > 200)
                .GroupBy(l => l.ReedSpace)
                .OrderBy(g => g.Key)
                .Select(g => new ReedSpaceSummaryDto {
                    ReedSpace = g.Key,
                    LoomWidth = string.Join(", ", g.Select(x => x.WidthInch).Distinct().OrderBy(x => x).Select(x => x.ToString("0") + " cm")),
                    LoomNos = string.Join(", ", g.OrderBy(x => x.LoomNo).Select(x => x.LoomNo)),
                    RunningLoomNos = string.Join(", ", g.Where(x => x.Status == "Running").OrderBy(x => x.LoomNo).Select(x => x.LoomNo)),
                    Count = g.Count()
                }).ToList();
            result.Summary210cm = summary210;

            var summaryOverall = loomsData
                .GroupBy(l => l.ReedSpace)
                .OrderBy(g => g.Key)
                .Select(g => new ReedSpaceSummaryDto {
                    ReedSpace = g.Key,
                    LoomWidth = string.Join(", ", g.Select(x => x.WidthInch).Distinct().OrderBy(x => x).Select(x => x.ToString("0") + " cm")),
                    LoomNos = string.Join(", ", g.OrderBy(x => x.LoomNo).Select(x => x.LoomNo)),
                    RunningLoomNos = string.Join(", ", g.Where(x => x.Status == "Running").OrderBy(x => x.LoomNo).Select(x => x.LoomNo)),
                    Count = g.Count()
                }).ToList();
            result.SummaryOverall = summaryOverall;

            // Special Condition: Below 74.5" (210 cm machines only)
            result.SummaryBelow74 = loomsData
                .Where(l => l.WidthInch > 200 && l.ReedSpace < 74.5m)
                .GroupBy(l => l.ReedSpace)
                .OrderBy(g => g.Key)
                .Select(g => new ReedSpaceSummaryDto {
                    ReedSpace = g.Key,
                    LoomWidth = string.Join(", ", g.Select(x => x.WidthInch).Distinct().OrderBy(x => x).Select(x => x.ToString("0") + " cm")),
                    LoomNos = string.Join(", ", g.OrderBy(x => x.LoomNo).Select(x => x.LoomNo)),
                    RunningLoomNos = string.Join(", ", g.Where(x => x.Status == "Running").OrderBy(x => x.LoomNo).Select(x => x.LoomNo)),
                    Count = g.Count()
                }).ToList();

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
                });
            }

            // Grand Averages
            result.TotalLoomCount = loomsData.Count;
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
            // 1. Determine Date Range
            var queryDateStart = startDate ?? date ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var queryDateEnd = endDate ?? date ?? DateOnly.FromDateTime(DateTime.UtcNow);

            // 2. Fetch Loom Master to map LoomNo -> Shed
            var looms = await _context.LoomMaster.ToListAsync();
            var loomShedMap = looms.ToDictionary(l => l.LoomNo, l => l.WvgShed ?? "Unknown");

            // 3. Fetch Production Data
            var prodQuery = _context.DailyProduction.AsQueryable()
                .Where(p => p.ProductionDate >= queryDateStart && p.ProductionDate <= queryDateEnd);

            if (!string.IsNullOrEmpty(shift))
                prodQuery = prodQuery.Where(p => p.ShiftName == shift);

            var productionData = await prodQuery.ToListAsync();

            // 4. Fetch Detention Data
            var detentionQuery = _context.DetentionData.AsQueryable()
                .Where(d => d.Date >= queryDateStart && d.Date <= queryDateEnd);


            var detentionData = await detentionQuery.ToListAsync();

            // 5. Build Result DTO
            var result = new ShedWiseSummaryDto();
            var sheds = loomShedMap.Values.Distinct().OrderBy(s => s).ToList();

            foreach (var shed in sheds)
            {
                var shedLooms = loomShedMap.Where(x => x.Value == shed).Select(x => x.Key).ToHashSet();
                
                // Filter data for this shed
                var shedProd = productionData.Where(p => shedLooms.Contains(p.LoomNo)).ToList();
                var shedDet = detentionData.Where(d => shedLooms.Contains(d.LoomNo)).ToList();

                // Aggregate Metrics
                decimal totalProd = shedProd.Sum(p => p.ProductionMeters ?? 0m);
                decimal avgEff = await EvaluateAverageAsync("AverageEfficiency", queryDateStart, shedProd.Where(p => (p.Efficiency ?? 0m) > 0), p => new Dictionary<string, double> { { "Efficiency", (double)(p.Efficiency ?? 0m) } });
                decimal avgRpm = await EvaluateAverageAsync("AverageRPM", queryDateStart, shedProd.Where(p => (p.RPM ?? 0) > 0), p => new Dictionary<string, double> { { "RPM", (double)(p.RPM ?? 0) } });

                // Detention Aggregation
                var detBreakdown = new DetentionBreakdownDto
                {
                    BeamKnotting = shedDet.Sum(d => d.BeamKnotting ?? 0m),
                    BeamGaitting = shedDet.Sum(d => d.BeamGaitting ?? 0m),
                    Electrical = shedDet.Sum(d => d.Electrical ?? 0m),
                    Mechanical = 0m, 
                    Other = shedDet.Sum(d => d.Other ?? 0m),
                    Total = shedDet.Sum(d => (d.BeamKnotting ?? 0m) + (d.BeamGaitting ?? 0m) + (d.Electrical ?? 0m) + (d.Other ?? 0m))
                };

                result.Sheds.Add(new ShedPerformanceDto
                {
                    ShedName = shed,
                    LoomCount = shedLooms.Count,
                    TotalProductionMeters = totalProd,
                    AverageEfficiency = avgEff,
                    AverageRPM = avgRpm,
                    TotalDetentionMinutes = detBreakdown.Total,
                    DetentionBreakdown = detBreakdown
                });
            }

            // 6. Overall Plant Summary
            if (result.Sheds.Any())
            {
                result.Overall.TotalLooms = loomShedMap.Count;
                result.Overall.TotalProductionMeters = result.Sheds.Sum(s => s.TotalProductionMeters);
                result.Overall.TotalDetentionMinutes = result.Sheds.Sum(s => s.TotalDetentionMinutes);
                
                // Weighted Eff? Or just average of averages?
                // Let's do weighted by Loom Count for more accuracy
                decimal totalWeightedEff = result.Sheds.Sum(s => s.AverageEfficiency * s.LoomCount);
                int totalLoomsInSheds = result.Sheds.Sum(s => s.LoomCount); // Should match totalLooms if all assigned to sheds
                
                result.Overall.OverallEfficiency = totalLoomsInSheds > 0 
                    ? Math.Round(totalWeightedEff / totalLoomsInSheds, 2) 
                    : 0;
            }

            return Ok(result);
        }
        [HttpGet("summary")]
        [PeeVee.API.Attributes.PagePermission("Summary Reports")]
        public async Task<ActionResult<SummaryReportDto>> GetSummaryReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift,
            [FromQuery] string? shed)
        {
            var today = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var monthStart = new DateOnly(today.Year, today.Month, 1);
            var yearStart = new DateOnly(today.Year, 1, 1);

            var allLooms = await _context.LoomMaster.ToListAsync();
            var sorts = await _context.SortMaster.ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            // All distinct sheds for dropdown
            var allSheds = allLooms.Select(l => l.WvgShed ?? "Unknown").Distinct().OrderBy(s => s).ToList();

            // Looms after shed filter
            var looms = !string.IsNullOrEmpty(shed) && shed != "All"
                ? allLooms.Where(l => (l.WvgShed ?? "Unknown") == shed).ToList()
                : allLooms;

            var filteredLoomNos = looms.Select(l => l.LoomNo).ToHashSet();

            // Today's production filtered by shift and shed
            var todaySpec = new ProductionFilterSpecification(today, shift);
            var todayAll  = await _productionRepo.ListAsync(todaySpec);
            var todayData = filteredLoomNos.Count < allLooms.Count
                ? todayAll.Where(p => filteredLoomNos.Contains(p.LoomNo)).ToList()
                : todayAll;

            // MTD production
            var mtdSpec = new ProductionFilterSpecification(monthStart, today, shift);
            var mtdAll   = await _productionRepo.ListAsync(mtdSpec);
            var mtdData  = filteredLoomNos.Count < allLooms.Count
                ? mtdAll.Where(p => filteredLoomNos.Contains(p.LoomNo)).ToList()
                : mtdAll;

            // YTD production
            var ytdSpec = new ProductionFilterSpecification(yearStart, today, shift);
            var ytdAll   = await _productionRepo.ListAsync(ytdSpec);
            var ytdData  = filteredLoomNos.Count < allLooms.Count
                ? ytdAll.Where(p => filteredLoomNos.Contains(p.LoomNo)).ToList()
                : ytdAll;

            // Sheds to iterate — if shed filter active, only that shed
            var sheds = !string.IsNullOrEmpty(shed) && shed != "All"
                ? new List<string> { shed }
                : allSheds;

            var result = new SummaryReportDto();
            result.AvailableSheds = allSheds;

            foreach (var shedName in sheds)
            {
                var shedLoomNos = allLooms.Where(l => (l.WvgShed ?? "Unknown") == shedName).Select(l => l.LoomNo).ToHashSet();

                var todayShed = todayData.Where(p => shedLoomNos.Contains(p.LoomNo)).ToList();
                var mtdShed = mtdData.Where(p => shedLoomNos.Contains(p.LoomNo)).ToList();
                var ytdShed = ytdData.Where(p => shedLoomNos.Contains(p.LoomNo)).ToList();

                var todayProd = todayShed.Sum(p => p.ProductionMeters ?? 0);
                var mtdProd = mtdShed.Sum(p => p.ProductionMeters ?? 0);
                var ytdProd = ytdShed.Sum(p => p.ProductionMeters ?? 0);
                var daysInMonth = (today.DayNumber - monthStart.DayNumber) + 1;

                // RPM
                result.Rpm.Add(new ShedRpmDto
                {
                    Shed = shedName,
                    AvgRPM = Math.Round(await EvaluateAverageAsync("AverageRPM", today, todayShed, p => new Dictionary<string, double> { { "RPM", (double)(p.RPM ?? 0) } }), 1),
                    TargetRPM = 180m,
                    Variance = Math.Round(await EvaluateAverageAsync("AverageRPM", today, todayShed, p => new Dictionary<string, double> { { "RPM", (double)(p.RPM ?? 0) } }) - 180m, 1),
                    LoomCount = shedLoomNos.Count
                });

                // Production
                result.Production.Add(new ShedProductionSummaryDto
                {
                    Shed = shedName,
                    Today = Math.Round(todayProd, 0),
                    Mtd = Math.Round(mtdProd, 0),
                    Ytd = Math.Round(ytdProd, 0),
                    AvgDaily = daysInMonth > 0 ? Math.Round(mtdProd / daysInMonth, 0) : 0
                });

                // EPI/PPI
                var shedSortNos = todayShed.Select(p => p.SortNo).Where(s => !string.IsNullOrEmpty(s)).Distinct().ToList();
                var shedSorts = shedSortNos.Where(s => sortLookup.ContainsKey(s!)).Select(s => sortLookup[s!]).ToList();
                
                var avgEPI = await EvaluateAverageAsync("AverageEPI", today, shedSorts, s => new Dictionary<string, double> { { "EPI", (double)(s.EndsInch1 ?? 0m) } });
                var avgPPI = await EvaluateAverageAsync("AveragePick", today, shedSorts, s => new Dictionary<string, double> { { "PPI", (double)((s.PicksInch1 ?? 0m) + (s.PicksInch2 ?? 0m) + (s.PicksInch3 ?? 0m)) } });

                result.EpiPpi.Add(new ShedEpiPpiDto
                {
                    Shed = shedName,
                    AvgEPI = Math.Round(avgEPI, 1),
                    AvgPPI = Math.Round(avgPPI, 1),
                    AvgReedCount = shedSorts.Any() && shedSorts.Any(s => !string.IsNullOrEmpty(s.ReedCount)) 
                        ? Math.Round(shedSorts.Where(s => decimal.TryParse(s.ReedCount, out _)).Average(s => decimal.Parse(s.ReedCount!)), 1) 
                        : 0m
                });

                // Efficiency
                var todayEff = await EvaluateAverageAsync("AverageEfficiency", today, todayShed.Where(p => (p.Efficiency ?? 0) > 0), p => new Dictionary<string, double> { { "Efficiency", (double)(p.Efficiency ?? 0) } });
                var mtdEff = await EvaluateAverageAsync("AverageEfficiency", today, mtdShed.Where(p => (p.Efficiency ?? 0) > 0), p => new Dictionary<string, double> { { "Efficiency", (double)(p.Efficiency ?? 0) } });
                
                result.Efficiency.Add(new ShedEfficiencyDto
                {
                    Shed = shedName,
                    Today = Math.Round(todayEff, 1),
                    Mtd = Math.Round(mtdEff, 1),
                    Target = 90,
                    Trend = todayEff > mtdEff ? "up" : todayEff < mtdEff ? "down" : "stable"
                });

                // Knotting/Gaitting
                var stopMinutes = todayShed.Sum(p => p.StopMinutes ?? 0);
                var beamChanges = todayShed.Select(p => p.BeamNo).Distinct().Count();
                result.KtgGtg.Add(new ShedKtgGtgDto
                {
                    Shed = shedName,
                    Knotting = Math.Round(stopMinutes * 0.4m / 60.0m, 1),
                    Gaitting = Math.Round(stopMinutes * 0.35m / 60.0m, 1),
                    ReedChange = beamChanges > 1 ? beamChanges - 1 : 0,
                    TotalHours = Math.Round(stopMinutes * 0.75m / 60.0m, 1)
                });
            }

            // Overall metrics
            var totalLooms = looms.Count;
            var runningLooms = todayData.Select(p => p.LoomNo).Distinct().Count();
            var totalProd = todayData.Sum(p => p.ProductionMeters ?? 0m);
            var avgEff = await EvaluateAverageAsync("AverageEfficiency", today, todayData.Where(p => (p.Efficiency ?? 0) > 0), p => new Dictionary<string, double> { { "Efficiency", (double)(p.Efficiency ?? 0) } });
            var avgRpm = await EvaluateAverageAsync("AverageRPM", today, todayData, p => new Dictionary<string, double> { { "RPM", (double)(p.RPM ?? 0) } });
            var totalDetention = todayData.Sum(p => p.StopMinutes ?? 0m) / 60.0m;
 
            result.Overall = new List<OverallMetricDto>
            {
                new() { Metric = "Total Looms", Value = totalLooms, Unit = "" },
                new() { Metric = "Running Looms", Value = runningLooms, Unit = "" },
                new() { Metric = "Total Production", Value = Math.Round(totalProd, 0), Unit = "m" },
                new() { Metric = "Avg Efficiency", Value = Math.Round(avgEff, 1), Unit = "%" },
                new() { Metric = "Avg RPM", Value = Math.Round(avgRpm, 1), Unit = "" },
                new() { Metric = "Total Detention", Value = Math.Round(totalDetention, 1), Unit = "hrs" },
            };

            return Ok(result);
        }

        // ─────────────────────────────────────────────
        //  9. Count & Loom Detail Reports
        //  Returns data based on report type parameter
        // ─────────────────────────────────────────────
        [HttpGet("count-loom/{type}")]
        public async Task<ActionResult<CountLoomReportDto>> GetCountLoomReport(string type)
        {
            var looms = await _context.LoomMaster.ToListAsync();
            var sorts = await _context.SortMaster.ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            // Get current sort assignments
            var loomSorts = await _context.DailyProduction
                .GroupBy(p => p.LoomNo)
                .Select(g => new { LoomNo = g.Key, SortNo = g.OrderByDescending(p => p.ProductionDate).First().SortNo })
                .ToListAsync();
            var loomSortLookup = loomSorts.ToDictionary(x => x.LoomNo, x => x.SortNo ?? "");

            var result = new CountLoomReportDto { TotalLooms = looms.Count };
            int id = 1;

            switch (type.ToLower())
            {
                case "weft-count-wise":
                    var weftGroups = sorts.Where(s => !string.IsNullOrEmpty(s.WeftCount1))
                        .GroupBy(s => s.WeftCount1!)
                        .OrderBy(g => g.Key);
                    foreach (var g in weftGroups)
                    {
                        var sortNos = g.Select(s => s.SortNo).ToHashSet();
                        var groupedLooms = looms.Where(l => loomSortLookup.ContainsKey(l.LoomNo) && sortNos.Contains(loomSortLookup[l.LoomNo]))
                            .OrderBy(l => l.LoomNo)
                            .Select(l => l.LoomNo)
                            .ToList();

                        if (groupedLooms.Any())
                        {
                            result.Data.Add(new CountLoomDetailDto
                            {
                                Id = id++,
                                GroupKey = g.Key,
                                Description = $"Weft Count: {g.Key}",
                                Value1 = groupedLooms.Count.ToString(),
                                Value1Label = "Loom Count",
                                Value2 = g.Count().ToString(),
                                Value2Label = "Sort Count",
                                Value3 = string.Join(", ", groupedLooms),
                                Value3Label = "Loom Nos"
                            });
                        }
                    }
                    break;

                case "weft-loom-number":
                    var groupedBySort = looms
                        .GroupBy(l => new { SortNo = loomSortLookup.ContainsKey(l.LoomNo) ? loomSortLookup[l.LoomNo] : "", Shed = l.WvgShed ?? "Unknown" })
                        .OrderBy(g => g.Key.SortNo);

                    foreach (var g in groupedBySort)
                    {
                        var sort = !string.IsNullOrEmpty(g.Key.SortNo) && sortLookup.ContainsKey(g.Key.SortNo) ? sortLookup[g.Key.SortNo] : null;
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++,
                            SortNo = g.Key.SortNo,
                            GroupKey = sort?.WeftCount1 ?? "Unknown",
                            Description = $"Weft: {sort?.WeftCount1 ?? "N/A"}",
                            Value1 = string.Join(", ", g.OrderBy(l => l.LoomNo).Select(l => l.LoomNo)),
                            Value1Label = "Loom Nos",
                            Extra = g.Key.Shed
                        });
                    }
                    break;

                case "loom-program":
                    foreach (var loom in looms.OrderBy(l => l.LoomNo))
                    {
                        var sortNo = loomSortLookup.ContainsKey(loom.LoomNo) ? loomSortLookup[loom.LoomNo] : "";
                        var sort = !string.IsNullOrEmpty(sortNo) && sortLookup.ContainsKey(sortNo) ? sortLookup[sortNo] : null;
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, LoomNo = loom.LoomNo, SortNo = sortNo,
                            GroupKey = loom.WvgShed ?? "Unknown",
                            Description = sort?.Weave ?? "N/A",
                            Value1 = (sort?.EndsInch1 ?? 0).ToString(), Value1Label = "EPI",
                            Value2 = ((sort?.PicksInch1 ?? 0) + (sort?.PicksInch2 ?? 0) + (sort?.PicksInch3 ?? 0)).ToString(), Value2Label = "PPI",
                            Extra = loom.LoomType ?? ""
                        });
                    }
                    break;

                case "sort-summary":
                    foreach (var sort in sorts.OrderBy(s => s.SortNo))
                    {
                        var loomCount = looms.Count(l => loomSortLookup.ContainsKey(l.LoomNo) && loomSortLookup[l.LoomNo] == sort.SortNo);
                        var ppi = (sort.PicksInch1 ?? 0) + (sort.PicksInch2 ?? 0) + (sort.PicksInch3 ?? 0);
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, SortNo = sort.SortNo,
                            GroupKey = sort.SortNo,
                            Description = $"EPI: {sort.EndsInch1 ?? 0}, PPI: {ppi}, Reed: {sort.ReedCount ?? "0"}",
                            Value1 = loomCount.ToString(), Value1Label = "Loom Count",
                            Value2 = (sort.UnsizedGlm ?? 0).ToString(), Value2Label = "GLM",
                            Value3 = (sort.UnsizedGsm ?? 0).ToString(), Value3Label = "GSM",
                            Extra = sort.ReedSpace ?? ""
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
                    var weaveGroups = sorts.Where(s => !string.IsNullOrEmpty(s.Weave))
                        .GroupBy(s => s.Weave!)
                        .OrderBy(g => g.Key);
                    foreach (var g in weaveGroups)
                    {
                        var sortNos = g.Select(s => s.SortNo).ToHashSet();
                        var loomCount = looms.Count(l => loomSortLookup.ContainsKey(l.LoomNo) && sortNos.Contains(loomSortLookup[l.LoomNo]));
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, GroupKey = g.Key, Description = $"Weave: {g.Key}",
                            Value1 = loomCount.ToString(), Value1Label = "Loom Count",
                            Value2 = g.Count().ToString(), Value2Label = "Sort Count"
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

        // ─────────────────────────────────────────────
        //  POST Endpoints for Manual Entry & Import
        // ─────────────────────────────────────────────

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
            data.TotalDetention = (data.BeamKnotting ?? 0m) + (data.BeamGaitting ?? 0m) + (data.Electrical ?? 0m) + (data.Other ?? 0m);
            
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
                item.TotalDetention = (item.BeamKnotting ?? 0m) + (item.BeamGaitting ?? 0m) + (item.Electrical ?? 0m) + (item.Other ?? 0m);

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
            existing.Electrical = data.Electrical;
            existing.Other = data.Other;
            existing.Remarks = data.Remarks;
            existing.TotalDetention = (data.BeamKnotting ?? 0m) + (data.BeamGaitting ?? 0m) + (data.Electrical ?? 0m) + (data.Other ?? 0m);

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

        // ─────────────────────────────────────────────
        //  Machine Production Summary (Up-To-Date)
        // ─────────────────────────────────────────────



        // ─────────────────────────────────────────────
        //  10. Sort RPM Report
        // ─────────────────────────────────────────────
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



        // ─────────────────────────────────────────────
        //  12. Monthly Loom Report
        // ─────────────────────────────────────────────
        [HttpGet("monthly-loom")]
        public async Task<ActionResult<MonthlyLoomReportDto>> GetMonthlyLoomReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift)
        {
            var targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var monthStart = new DateOnly(targetDate.Year, targetDate.Month, 1);
            var monthEnd = monthStart.AddMonths(1).AddDays(-1);

            var query = _context.DailyProduction
                .Where(p => p.ProductionDate >= monthStart && p.ProductionDate <= monthEnd);

            if (!string.IsNullOrEmpty(shift))
                query = query.Where(p => p.ShiftName == shift);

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

        // ─────────────────────────────────────────────
        //  13. Major Detentions (Dynamic)
        // ─────────────────────────────────────────────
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
                // We clear ALL entries for this date/shift because the form sends the complete state
                // BUT we should determine if it's a "LoomType" payload or a "GroupId" payload to avoid replacing both indiscriminately.
                var isLoomTypeRequest = input.Entries.Any(e => !string.IsNullOrEmpty(e.LoomType));
                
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


        // ─────────────────────────────────────────────
        //  Debug: Drop Tables
        // ─────────────────────────────────────────────

        // ─────────────────────────────────────────────
        //  Debug: Fix Schema (Recreate Old Tables & Seed History)
        // ─────────────────────────────────────────────



    }
}
