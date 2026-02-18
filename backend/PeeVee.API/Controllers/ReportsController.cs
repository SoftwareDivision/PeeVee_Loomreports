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
    public class ReportsController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IRepository<DailyProduction> _productionRepo;
        private readonly IRepository<DetentionData> _detentionRepo;
        private readonly IRepository<KnottingGaittingData> _knottingRepo;
        private readonly IRepository<MachineProductionData> _machineRepo;
        private readonly Services.IFormulaService _formulaService;

        public ReportsController(
            AppDbContext context,
            IRepository<DailyProduction> productionRepo,
            IRepository<DetentionData> detentionRepo,
            IRepository<KnottingGaittingData> knottingRepo,
            IRepository<MachineProductionData> machineRepo,
            Services.IFormulaService formulaService)
        {
            _context = context;
            _productionRepo = productionRepo;
            _detentionRepo = detentionRepo;
            _knottingRepo = knottingRepo;
            _machineRepo = machineRepo;
            _formulaService = formulaService;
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
            var maxDate = await _context.DailyProduction.MaxAsync(p => (DateTime?)p.ProductionDate);
            return Ok(new { MaxProductionDate = maxDate });
        }

        [HttpPost("debug/seed-today")]
        [Microsoft.AspNetCore.Authorization.AllowAnonymous]
        public async Task<IActionResult> SeedTodayData()
        {
            var today = DateTime.UtcNow.Date;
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
        //  DASHBOARD ENDPOINT
        // ─────────────────────────────────────────────
        [HttpGet("dashboard")]
        [PeeVee.API.Attributes.PagePermission("Dashboard")]
        public async Task<ActionResult<DashboardStatsDto>> GetDashboardStats()
        {
            var today = DateTime.UtcNow.Date;
            var monthStart = new DateTime(today.Year, today.Month, 1);
            var sevenDaysAgo = today.AddDays(-6); // Include today = 7 days

            // 1. Today's Stats
            var todayData = await _context.DailyProduction
                .Where(p => p.ProductionDate.Date == today)
                .ToListAsync();

            var mtdData = await _context.DailyProduction
                .Where(p => p.ProductionDate.Date >= monthStart && p.ProductionDate.Date <= today)
                .ToListAsync();

            var todayProd = todayData.Sum(p => p.ProductionMeters ?? 0);
            var todayEff = todayData.Any(p => (p.Efficiency ?? 0) > 0) 
                           ? todayData.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) 
                           : 0;
            var activeLooms = todayData.Select(p => p.LoomNo).Distinct().Count();
            var totalStopMins = todayData.Sum(p => p.StopMinutes ?? 0);
            var totalDetentionHours = Math.Round(totalStopMins / 60.0, 1);

            // 2. Shift Performance
            var shifts = new[] { "A", "B", "C" };
            var shiftPerformance = new List<ShiftPerformanceDto>();
            
            foreach (var shift in shifts)
            {
                var sData = todayData.Where(p => p.ShiftName == shift).ToList();
                var sMtdData = mtdData.Where(p => p.ShiftName == shift).ToList();

                var sTodayProd = Math.Round(sData.Sum(p => p.ProductionMeters ?? 0), 0);
                var sTodayEff = Math.Round(sData.Any(p => (p.Efficiency ?? 0) > 0) ? sData.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0, 1);
                
                var sMtdProd = Math.Round(sMtdData.Sum(p => p.ProductionMeters ?? 0), 0);
                var sMtdEff = Math.Round(sMtdData.Any(p => (p.Efficiency ?? 0) > 0) ? sMtdData.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0, 1);

                shiftPerformance.Add(new ShiftPerformanceDto
                {
                    Shift = shift,
                    TodayProduction = sTodayProd,
                    TodayEfficiency = sTodayEff,
                    MtdProduction = sMtdProd,
                    MtdEfficiency = sMtdEff,
                    Trend = sTodayEff > sMtdEff ? "up" : sTodayEff < sMtdEff ? "down" : "stable"
                });
            }

            // 3. Trend Data (Last 7 Days)
            var trendData = await _context.DailyProduction
                .Where(p => p.ProductionDate.Date >= sevenDaysAgo && p.ProductionDate.Date <= today)
                .GroupBy(p => p.ProductionDate.Date)
                .Select(g => new
                {
                    Date = g.Key,
                    Production = g.Sum(p => p.ProductionMeters ?? 0),
                    Efficiency = g.Where(x => x.RunMinutes > 0).Average(p => p.Efficiency ?? 0)
                })
                .OrderBy(x => x.Date)
                .ToListAsync();

            var trendDtos = trendData.Select(t => new TrendDataDto
            {
                Date = t.Date.ToString("dd MMM"),
                Production = Math.Round(t.Production, 0),
                Efficiency = Math.Round(t.Efficiency, 1)
            }).ToList();

            // 4. Major Detentions (Grouped by Reason columns)
            var todayDetentions = await _context.DetentionData
                .Where(d => d.Date.Date == today)
                .ToListAsync();

            var mtdDetentions = await _context.DetentionData
                .Where(d => d.Date.Date >= monthStart && d.Date.Date <= today)
                .ToListAsync();

            var majorDetentionList = new List<MajorDetentionDto>();
            var reasons = new[] { "PowerFailure", "Compressor", "LabourShort", "Other" }; // Matches model property names roughly

            foreach (var reason in reasons)
            {
                double todayVal = 0;
                double mtdVal = 0;
                int affectedLooms = 0;

                if (reason == "PowerFailure")
                {
                    todayVal = (double)todayDetentions.Sum(d => d.PowerFailure);
                    mtdVal = (double)mtdDetentions.Sum(d => d.PowerFailure);
                    affectedLooms = todayDetentions.Where(d => d.PowerFailure > 0).Select(d => d.LoomNo).Distinct().Count();
                }
                else if (reason == "Compressor")
                {
                    todayVal = (double)todayDetentions.Sum(d => d.Compressor);
                    mtdVal = (double)mtdDetentions.Sum(d => d.Compressor);
                    affectedLooms = todayDetentions.Where(d => d.Compressor > 0).Select(d => d.LoomNo).Distinct().Count();
                }
                else if (reason == "LabourShort")
                {
                    todayVal = (double)todayDetentions.Sum(d => d.LabourShort);
                    mtdVal = (double)mtdDetentions.Sum(d => d.LabourShort);
                    affectedLooms = todayDetentions.Where(d => d.LabourShort > 0).Select(d => d.LoomNo).Distinct().Count();
                }
                else if (reason == "Other")
                {
                    todayVal = (double)todayDetentions.Sum(d => d.Other + d.General); // Combine General + Other
                    mtdVal = (double)mtdDetentions.Sum(d => d.Other + d.General);
                    affectedLooms = todayDetentions.Where(d => (d.Other + d.General) > 0).Select(d => d.LoomNo).Distinct().Count();
                }

                if (todayVal > 0 || mtdVal > 0)
                {
                    majorDetentionList.Add(new MajorDetentionDto
                    {
                        Type = reason,
                        Today = Math.Round(todayVal, 0),
                        UpToDate = Math.Round(mtdVal, 0),
                        AffectedLooms = affectedLooms
                    });
                }
            }

            return Ok(new DashboardStatsDto
            {
                TodayProduction = Math.Round(todayProd, 0),
                TodayEfficiency = Math.Round(todayEff, 1),
                ActiveLooms = activeLooms,
                TotalDetention = totalDetentionHours,
                ShiftPerformance = shiftPerformance,
                ProductionTrend = trendDtos,
                MajorDetentions = majorDetentionList.OrderByDescending(d => d.Today).ToList()
            });
        }

        // ─────────────────────────────────────────────
        //  Existing: Average Reports
        // ─────────────────────────────────────────────
        [HttpGet("averages")]
        [PeeVee.API.Attributes.PagePermission("Average Reports")]
        public async Task<ActionResult<AverageReportDto>> GetAverageReport(
            [FromQuery] DateTime? date, 
            [FromQuery] string? shift,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
        {
            var query = _context.DailyProduction.AsQueryable();

            if (date.HasValue)
                query = query.Where(p => p.ProductionDate.Date == date.Value.Date);
            else if (startDate.HasValue && endDate.HasValue)
                query = query.Where(p => p.ProductionDate.Date >= startDate.Value.Date 
                                      && p.ProductionDate.Date <= endDate.Value.Date);
            else if (startDate.HasValue)
                query = query.Where(p => p.ProductionDate.Date >= startDate.Value.Date);
            else if (endDate.HasValue)
                query = query.Where(p => p.ProductionDate.Date <= endDate.Value.Date);

            if (!string.IsNullOrEmpty(shift))
                query = query.Where(p => p.ShiftName == shift);

            var loomCounts = await query
                .GroupBy(p => p.SortNo)
                .Select(g => new { SortNo = g.Key, LoomCount = g.Count() })
                .ToListAsync();

            if (!loomCounts.Any())
                return new AverageReportDto();

            var sortNos = loomCounts.Select(l => l.SortNo).Distinct().ToList();
            var sorts = await _context.SortMaster
                .Where(s => sortNos.Contains(s.SortNo))
                .ToListAsync();

            var response = new AverageReportDto();
            int idCounter = 1;
            foreach (var item in loomCounts)
            {
                var sort = sorts.FirstOrDefault(s => s.SortNo == item.SortNo);
                if (sort == null) continue;

                response.WarpCount.Add(new WarpCountDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    Description = sort.Remarks ?? sort.Weave ?? "",
                    WarpCount = sort.WarpCount1 ?? "Unknown",
                    LoomCount = item.LoomCount
                });

                response.WeftCount.Add(new WeftCountDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    Description = sort.Remarks ?? sort.Weave ?? "",
                    WeftCount = sort.WeftCount1 ?? "Unknown",
                    LoomCount = item.LoomCount
                });

                response.Glm.Add(new GlmDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    WarpGlm = 0,
                    WeftGlm = 0,
                    TotalGlm = sort.UnsizedGlm ?? 0,
                    LoomCount = item.LoomCount
                });

                response.Gsm.Add(new GsmDto
                {
                    Id = idCounter,
                    SortNo = sort.SortNo,
                    WarpGsm = 0,
                    WeftGsm = 0,
                    TotalGsm = sort.UnsizedGsm ?? 0,
                    LoomCount = item.LoomCount
                });

                idCounter++;
            }

            return Ok(response);
        }
        // ─────────────────────────────────────────────
        //  EXTERNAL REPORT APIS (GLM, GSM, COUNT)
        // ─────────────────────────────────────────────

        public class ExternalReportRequest
        {
            public DateTime FromDate { get; set; }
            public DateTime ToDate { get; set; }
        }

        [HttpPost("GetDataGLM")]
        [PeeVee.API.Attributes.PagePermission("Average Reports")]
        public async Task<ActionResult<object>> GetDataGLM([FromBody] ExternalReportRequest request)
        {
            // Calculate weighted average GLM based on production meters
            var query = _context.DailyProduction.AsQueryable()
                .Where(p => p.ProductionDate.Date >= request.FromDate.Date && 
                            p.ProductionDate.Date <= request.ToDate.Date);

            var productionData = await query
                .Select(p => new { p.SortNo, p.ProductionMeters })
                .ToListAsync();

            if (!productionData.Any())
                return Ok(new { labels = new[] { "Avg Warp GLM", "Avg Weft GLM", "Avg GLM" }, series = new[] { 0.0, 0.0, 0.0 } });

            var sortNos = productionData.Select(p => p.SortNo).Distinct().ToList();
            var sorts = await _context.SortMaster.Where(s => sortNos.Contains(s.SortNo)).ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            double totalMeters = 0;
            double weightedTotalGlm = 0;

            // Warp/Weft GLM specific data is not available in SortMaster (only UnsizedGlm/Gsm).
            // Returning 0 for split metrics as per existing logic, calculating Total correctly.
            
            foreach (var item in productionData)
            {
                if (item.ProductionMeters.HasValue && !string.IsNullOrEmpty(item.SortNo) && sortLookup.ContainsKey(item.SortNo))
                {
                    var sort = sortLookup[item.SortNo];
                    var meters = item.ProductionMeters.Value;
                    
                    totalMeters += meters;
                    weightedTotalGlm += meters * (sort.UnsizedGlm ?? 0);
                }
            }

            var avgTotalGlm = totalMeters > 0 ? Math.Round(weightedTotalGlm / totalMeters, 2) : 0;

            return Ok(new
            {
                labels = new[] { "Avg Warp GLM", "Avg Weft GLM", "Avg GLM" },
                series = new[] { 0.0, 0.0, avgTotalGlm }
            });
        }

        [HttpPost("GetDataGSM")]
        [PeeVee.API.Attributes.PagePermission("Average Reports")]
        public async Task<ActionResult<object>> GetDataGSM([FromBody] ExternalReportRequest request)
        {
            var query = _context.DailyProduction.AsQueryable()
                .Where(p => p.ProductionDate.Date >= request.FromDate.Date &&
                            p.ProductionDate.Date <= request.ToDate.Date);

            var productionData = await query
                .Select(p => new { p.SortNo, p.ProductionMeters })
                .ToListAsync();

            if (!productionData.Any())
                return Ok(new { labels = new[] { "Avg Warp GSM", "Avg Weft GSM", "Avg GSM" }, series = new[] { 0.0, 0.0, 0.0 } });

            var sortNos = productionData.Select(p => p.SortNo).Distinct().ToList();
            var sorts = await _context.SortMaster.Where(s => sortNos.Contains(s.SortNo)).ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            double totalMeters = 0;
            double weightedTotalGsm = 0;

            foreach (var item in productionData)
            {
                if (item.ProductionMeters.HasValue && !string.IsNullOrEmpty(item.SortNo) && sortLookup.ContainsKey(item.SortNo))
                {
                    var sort = sortLookup[item.SortNo];
                    var meters = item.ProductionMeters.Value;

                    totalMeters += meters;
                    weightedTotalGsm += meters * (sort.UnsizedGsm ?? 0);
                }
            }

            var avgTotalGsm = totalMeters > 0 ? Math.Round(weightedTotalGsm / totalMeters, 2) : 0;

            return Ok(new
            {
                labels = new[] { "Avg Warp GSM", "Avg Weft GSM", "Avg GSM" },
                series = new[] { 0.0, 0.0, avgTotalGsm }
            });
        }

        [HttpPost("GetAVGCount")]
        [PeeVee.API.Attributes.PagePermission("Average Reports")]
        public async Task<ActionResult<object>> GetAVGCount([FromBody] ExternalReportRequest request)
        {
            // NOTE: Frontend subtracts 1 day, so we treat dates as-is here.
            var query = _context.DailyProduction.AsQueryable()
                .Where(p => p.ProductionDate.Date >= request.FromDate.Date &&
                            p.ProductionDate.Date <= request.ToDate.Date);

            var productionData = await query
                .Select(p => new { p.SortNo, p.ProductionMeters })
                .ToListAsync();

            if (!productionData.Any())
                return Ok(new { labels = new[] { "Avg Warp Count", "Avg Weft Count", "Avg Count" }, series = new[] { 0.0, 0.0, 0.0 } });

            var sortNos = productionData.Select(p => p.SortNo).Distinct().ToList();
            var sorts = await _context.SortMaster.Where(s => sortNos.Contains(s.SortNo)).ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            double totalMeters = 0;
            double weightedWarpCount = 0;
            double weightedWeftCount = 0;

            foreach (var item in productionData)
            {
                if (item.ProductionMeters.HasValue && !string.IsNullOrEmpty(item.SortNo) && sortLookup.ContainsKey(item.SortNo))
                {
                    var sort = sortLookup[item.SortNo];
                    var meters = item.ProductionMeters.Value;

                    // Parse Counts (Remove 's' or non-digits)
                    double warpVal = ParseCount(sort.WarpCount1);
                    double weftVal = ParseCount(sort.WeftCount1);

                    totalMeters += meters;
                    weightedWarpCount += meters * warpVal;
                    weightedWeftCount += meters * weftVal;
                }
            }

            var avgWarp = totalMeters > 0 ? Math.Round(weightedWarpCount / totalMeters, 2) : 0;
            var avgWeft = totalMeters > 0 ? Math.Round(weightedWeftCount / totalMeters, 2) : 0;
            var avgTotal = Math.Round((avgWarp + avgWeft) / 2, 2); // Simple average of the two averages for Total

            return Ok(new
            {
                labels = new[] { "Avg Warp Count", "Avg Weft Count", "Avg Count" },
                series = new[] { avgWarp, avgWeft, avgTotal }
            });
        }

        private double ParseCount(string? countStr)
        {
            if (string.IsNullOrEmpty(countStr)) return 0;
            // Remove 's' or 'D' etc., keep digits and decimal
            var digits = new string(countStr.Where(c => char.IsDigit(c) || c == '.').ToArray());
            if (double.TryParse(digits, out double val)) return val;
            return 0;
        }

        // ─────────────────────────────────────────────
        //  1. Group-wise Report
        [HttpGet("group-wise")]
        [PeeVee.API.Attributes.PagePermission("Group Wise Report")]
        public async Task<ActionResult<GroupWiseReportDto>> GetGroupWiseReport(
            [FromQuery] DateTime? date,
            [FromQuery] string? shift)
        {
            var targetDate = date?.Date ?? DateTime.UtcNow.Date;
            var startOfMonth = new DateTime(targetDate.Year, targetDate.Month, 1);
            
            var groups = await _context.LoomGroups.ToListAsync();
            var sorts = await _context.SortMaster.ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            // Fetch Today's Data
            var todaySpec = new ProductionFilterSpecification(targetDate, null);
            var todayProdData = await _productionRepo.ListAsync(todaySpec);

            // Fetch MTD Data
            var mtdSpec = new ProductionFilterSpecification(startOfMonth, targetDate, null);
            var mtdProdData = await _productionRepo.ListAsync(mtdSpec);

            // Fetch Detention Data for Summary
            var todayDetentionSpec = new DetentionFilterSpecification(targetDate, null);
            var todayDetentions = await _detentionRepo.ListAsync(todayDetentionSpec);
            
            var mtdDetentionSpec = new DetentionFilterSpecification(null, null, startOfMonth, targetDate);
            var mtdDetentions = await _detentionRepo.ListAsync(mtdDetentionSpec);

            var result = new GroupWiseReportDto();

            foreach (var group in groups)
            {
                // Parse Loom Ranges
                var groupLoomNos = ParseLoomRanges(group.LoomRanges);

                var groupToday = todayProdData.Where(p => groupLoomNos.Contains(p.LoomNo)).ToList();
                var groupMtd = mtdProdData.Where(p => groupLoomNos.Contains(p.LoomNo)).ToList();
                
                // Helper to calc shift metrics
                async Task<ShiftMetricsDto> CalcShiftMetricsAsync(string shiftName)
                {
                    var sData = groupToday.Where(p => p.ShiftName == shiftName).ToList();
                    var prod = sData.Sum(p => p.ProductionMeters ?? 0);
                    var eff = sData.Any(p => (p.Efficiency ?? 0) > 0) 
                        ? sData.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) 
                        : 0;
                    
                    var stopMinutes = sData.Sum(p => p.StopMinutes ?? 0); 
                    var count = sData.Count;
                    var avgStopMinutes = count > 0 ? (double)stopMinutes / count : 0;

                    // Loss Eff: Use Formula (StopMinutes param represents avg stop minutes or total?)
                    // Logic analysis:
                    // Original: sum over records of (90/480 * p.StopMinutes) then divide by count.
                    // This is equivalent to (90/480) * (Sum(p.StopMinutes)/Count) = (90/480) * avgStopMinutes.
                    // Implementation: We pass "StopMinutes" as avgStopMinutes.
                    
                    var lossEff = await _formulaService.EvaluateAsync("LossEfficiency", targetDate, new Dictionary<string, double> 
                    {
                        { "StopMinutes", avgStopMinutes }
                    });
                    
                    // Total Efficiency: Use Formula
                    var totalEff = await _formulaService.EvaluateAsync("TotalEfficiency", targetDate, new Dictionary<string, double> 
                    {
                        { "Efficiency", eff },
                        { "LossEfficiency", lossEff }
                    });
                    
                    return new ShiftMetricsDto
                    {
                        Production = prod,
                        Efficiency = eff,
                        LossEfficiency = lossEff,
                        TotalEfficiency = totalEff
                    };
                }

                // Group Metrics Today
                var todayTotalMeters = groupToday.Sum(p => p.ProductionMeters ?? 0);
                var todayEff = groupToday.Any(p => (p.Efficiency ?? 0) > 0) ? groupToday.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0;
                var todayRpm = groupToday.Any(p => (p.RPM ?? 0) > 0) ? groupToday.Where(p => (p.RPM ?? 0) > 0).Average(p => p.RPM ?? 0) : 0;
                
                var groupTodaySortNos = groupToday.Select(p => p.SortNo).Distinct().ToList();
                var groupTodaySorts = groupTodaySortNos.Where(s => !string.IsNullOrEmpty(s) && sortLookup.ContainsKey(s)).Select(s => sortLookup[s!]).ToList();
                var todayEpi = groupTodaySorts.Any() ? groupTodaySorts.Average(s => s.EndsInch1 ?? 0) : 0;
                var todayPick = groupTodaySorts.Any() ? groupTodaySorts.Average(s => s.PicksInch1 ?? 0) : 0;

                // Group Metrics MTD
                var mtdTotalMeters = groupMtd.Sum(p => p.ProductionMeters ?? 0);
                var mtdEff = groupMtd.Any(p => (p.Efficiency ?? 0) > 0) ? groupMtd.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0;
                var mtdRpm = groupMtd.Any(p => (p.RPM ?? 0) > 0) ? groupMtd.Where(p => (p.RPM ?? 0) > 0).Average(p => p.RPM ?? 0) : 0;
                
                var groupMtdSortNos = groupMtd.Select(p => p.SortNo).Distinct().ToList();
                var groupMtdSorts = groupMtdSortNos.Where(s => !string.IsNullOrEmpty(s) && sortLookup.ContainsKey(s)).Select(s => sortLookup[s!]).ToList();
                var mtdEpi = groupMtdSorts.Any() ? groupMtdSorts.Average(s => s.EndsInch1 ?? 0) : 0;
                var mtdPick = groupMtdSorts.Any() ? groupMtdSorts.Average(s => s.PicksInch1 ?? 0) : 0;

                result.Groups.Add(new GroupProductionDto
                {
                    GroupId = group.GroupId,
                    GroupName = group.GroupName,
                    LoomRanges = group.LoomRanges,
                    ShiftA = await CalcShiftMetricsAsync("A"),
                    ShiftB = await CalcShiftMetricsAsync("B"),
                    ShiftC = await CalcShiftMetricsAsync("C"),
                    TotalMeters = new MetricPairDto { Today = todayTotalMeters, UpToDate = mtdTotalMeters },
                    AverageEfficiency = new MetricPairDto { Today = todayEff, UpToDate = mtdEff },
                    AvgEPI = new MetricPairDto { Today = todayEpi, UpToDate = mtdEpi },
                    AvgPick = new MetricPairDto { Today = todayPick, UpToDate = mtdPick },
                    AvgRPM = new MetricPairDto { Today = todayRpm, UpToDate = mtdRpm }
                });
            }

            // Calculations for Shift Summary
            foreach (var s in new[] { "A", "B", "C" })
            {
                var sToday = todayProdData.Where(p => p.ShiftName == s).ToList();
                var sMtd = mtdProdData.Where(p => p.ShiftName == s).ToList();
                
                result.ShiftSummary.Add(new ShiftSummaryDto
                {
                    Shift = s,
                    Production = new MetricPairDto { 
                        Today = sToday.Sum(p => p.ProductionMeters ?? 0), 
                        UpToDate = sMtd.Sum(p => p.ProductionMeters ?? 0) 
                    },
                    Efficiency = new MetricPairDto { 
                        Today = sToday.Any(p => (p.Efficiency ?? 0) > 0) ? sToday.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0,
                        UpToDate = sMtd.Any(p => (p.Efficiency ?? 0) > 0) ? sMtd.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0
                    }
                });
            }

            // Plant Averages
            var plantTodaySorts = todayProdData.Select(p => p.SortNo).Distinct().Where(s => !string.IsNullOrEmpty(s) && sortLookup.ContainsKey(s)).Select(s => sortLookup[s!]).ToList();
            var plantMtdSorts = mtdProdData.Select(p => p.SortNo).Distinct().Where(s => !string.IsNullOrEmpty(s) && sortLookup.ContainsKey(s)).Select(s => sortLookup[s!]).ToList();

            var plantAvgPickToday = plantTodaySorts.Any() ? plantTodaySorts.Average(s => s.PicksInch1 ?? 0) : 0;
            var plantAvgPickMtd = plantMtdSorts.Any() ? plantMtdSorts.Average(s => s.PicksInch1 ?? 0) : 0;
            
            var plantTotalProdToday = todayProdData.Sum(p => p.ProductionMeters ?? 0);
            var plantTotalProdMtd = mtdProdData.Sum(p => p.ProductionMeters ?? 0);

            // Today's Total Pick = 39.37 * (Today's Total production A+B+C) * Todays Avg Pick
            // Use Formula Service
            var totalPickToday = await _formulaService.EvaluateAsync("TotalPick", targetDate, new Dictionary<string, double> 
            {
                { "Production", plantTotalProdToday },
                { "AvgPick", plantAvgPickToday }
            });
            
             // Assuming same formula type/name applies to MTD but with MTD values
            var totalPickMtd = await _formulaService.EvaluateAsync("TotalPick", targetDate, new Dictionary<string, double> 
            {
                { "Production", plantTotalProdMtd },
                { "AvgPick", plantAvgPickMtd }
            });

            // Fallback to hardcoded if formula returns 0 implies missing formula or eval error, 
            // but for now we trust the seeded formula or user input. 
            // If evaluating to 0 is valid (e.g. 0 production), we keep it. 
            // Only if formula missing might we want hardcoded fallback, but requirement says "from that time onwards that formula must be used".
            
            result.PlantAvg = new PlantAvgDto
            {
                AvgPick = new MetricPairDto { Today = plantAvgPickToday, UpToDate = plantAvgPickMtd },
                AvgEPI = new MetricPairDto { Today = plantTodaySorts.Any() ? plantTodaySorts.Average(s => s.EndsInch1 ?? 0) : 0, UpToDate = plantMtdSorts.Any() ? plantMtdSorts.Average(s => s.EndsInch1 ?? 0) : 0 },
                AvgRPM = new MetricPairDto { Today = todayProdData.Any(p => (p.RPM ?? 0) > 0) ? todayProdData.Where(p => (p.RPM ?? 0) > 0).Average(p => p.RPM ?? 0) : 0, UpToDate = mtdProdData.Any(p => (p.RPM ?? 0) > 0) ? mtdProdData.Where(p => (p.RPM ?? 0) > 0).Average(p => p.RPM ?? 0) : 0 },
                TotalPick = new MetricPairDto { Today = totalPickToday, UpToDate = totalPickMtd }
            };

            // Major Detentions
            string FormatStopMinutes(double totalMins)
            {
                var span = TimeSpan.FromMinutes(totalMins);
                return $"{(int)span.TotalHours:D2}:{span.Minutes:D2}";
            }

            var detentionReasons = new[] { "POWER FAILURE/TRIP", "COMPRESSOR", "LABOUR SHORT", "OTHER" };
            foreach (var reason in detentionReasons)
            {
                double todayVal = 0;
                if (reason == "POWER FAILURE/TRIP") todayVal = todayDetentions.Sum(d => (double)d.PowerFailure);
                else if (reason == "COMPRESSOR") todayVal = todayDetentions.Sum(d => (double)d.Compressor);
                else if (reason == "LABOUR SHORT") todayVal = todayDetentions.Sum(d => (double)d.LabourShort);
                else todayVal = todayDetentions.Sum(d => (double)d.Other);

                double mtdVal = 0;
                if (reason == "POWER FAILURE/TRIP") mtdVal = mtdDetentions.Sum(d => (double)d.PowerFailure);
                else if (reason == "COMPRESSOR") mtdVal = mtdDetentions.Sum(d => (double)d.Compressor);
                else if (reason == "LABOUR SHORT") mtdVal = mtdDetentions.Sum(d => (double)d.LabourShort);
                else mtdVal = mtdDetentions.Sum(d => (double)d.Other);

                result.MajorDetentions.Add(new DetentionSummaryMetricDto
                {
                    Reason = reason,
                    Today = FormatStopMinutes(todayVal),
                    UpToDate = FormatStopMinutes(mtdVal)
                });
            }

            return Ok(result);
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
                else if (parts.Length == 1 && int.TryParse(parts[0], out int single))
                {
                    result.Add(single);
                }
            }
            return result;
        }

        // ─────────────────────────────────────────────
        //  2. E-Shed & Jacquard Report
        //  Groups by LoomType from LoomMaster (Using GroupWise DTO structure)
        // ─────────────────────────────────────────────
        [HttpGet("e-shed-jacquard")]
        [PeeVee.API.Attributes.PagePermission("E-Shed & Jacquard Report")]
        public async Task<ActionResult<GroupWiseReportDto>> GetEShedJacquardReport(
            [FromQuery] DateTime? date,
            [FromQuery] string? shift)
        {
            var targetDate = date?.Date ?? DateTime.UtcNow.Date;
            var startOfMonth = new DateTime(targetDate.Year, targetDate.Month, 1);
            
            // Fetch Loom Master to get Types
            var looms = await _context.LoomMaster.ToListAsync();
            // Determine unique Loom Types
            var loomTypes = looms.Select(l => l.LoomType ?? "Other").Distinct().OrderBy(t => t).ToList();

            var sorts = await _context.SortMaster.ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            // Fetch Data
            var todaySpec = new ProductionFilterSpecification(targetDate, null);
            var todayProdData = await _productionRepo.ListAsync(todaySpec);

            var mtdSpec = new ProductionFilterSpecification(startOfMonth, targetDate, null);
            var mtdProdData = await _productionRepo.ListAsync(mtdSpec);

            // Detentions (Same as GroupWise for global summary, or per type? 
            // "Report is same as group-wise report, just apply filter of loom type"
            // Usually Shift Summary and Plant Avg are global. But if the report is "E-Shed", maybe Plant Avg should be filtered too?
            // "apply filter of loom type and calculate accordingly" implies the whole report context might be just for those looms?
            // But usually "Plant Avg" implies the whole plant. 
            // However, if the user says "same as group-wise report", I'll keep the side panels global for now, OR filter them if "calculate accordingly" applies to everything.
            // Let's assume "calculate accordingly" means the logic for the *groups* (shes) is dynamic. The Shift/Plant summaries might still be global or filtered. 
            // Safest bet: The Shift Summary and Plant Avg should probably reflect the *E-Shed/Jacquard* context if it's a separate report.
            // But "Plant Average" literally means *Plant*.
            // I will compute Shift Summary and Plant Avg based on *all* data for now, consistent with GroupWise. 
            // If the user meant "Calculate *everything* based on these loom types", I'd need to filter everything. 
            // Given "Plant Avg" name, I stick to Global. But "Shift Summary" might be useful to be global too.
            // Wait, "apply filter of loom type" - if I filter the whole report by loom type, then Shift Summary should also be filtered?
            // No, the "Group" part is the Loom Type. The rest is context. 
            // I will make the *Groups* be the Loom Types. The Side panels (Shift Summary, Plant Avg) will remain Global as per standard dashboarding, unless requested otherwise.
            // Re-reading: "E-Shed & Jacquard Report is same as group-wise report, just apply filter of loom type and calculate acoordingly"
            // This might mean: The rows are E-Shed, Jacquard, etc. 
            // Okay, I will implement exactly that. Side panels will match GroupWise (Global).
            
            var todayDetentionSpec = new DetentionFilterSpecification(targetDate, null);
            var todayDetentions = await _detentionRepo.ListAsync(todayDetentionSpec);
            
            var mtdDetentionSpec = new DetentionFilterSpecification(null, null, startOfMonth, targetDate);
            var mtdDetentions = await _detentionRepo.ListAsync(mtdDetentionSpec);

            var result = new GroupWiseReportDto();

            // Create "Groups" based on Loom Types
            foreach (var type in loomTypes)
            {
                var typeLoomNos = looms.Where(l => (l.LoomType ?? "Other") == type).Select(l => l.LoomNo).ToList();
                
                var groupToday = todayProdData.Where(p => typeLoomNos.Contains(p.LoomNo)).ToList();
                var groupMtd = mtdProdData.Where(p => typeLoomNos.Contains(p.LoomNo)).ToList();

                // Reuse logic (duplicated for now to avoid complex refactor in one step)
                 ShiftMetricsDto CalcShiftMetrics(string shiftName)
                {
                    var sData = groupToday.Where(p => p.ShiftName == shiftName).ToList();
                    var prod = sData.Sum(p => p.ProductionMeters ?? 0);
                    var eff = sData.Any(p => (p.Efficiency ?? 0) > 0) 
                        ? sData.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) 
                        : 0;
                    
                    double totalLossEff = 0;
                    int count = 0;
                    foreach(var p in sData)
                    {
                        if ((p.Efficiency ?? 0) > 0 || (p.StopMinutes ?? 0) > 0)
                        {
                            double loss = (90.0 / 480.0) * (p.StopMinutes ?? 0);
                            totalLossEff += loss;
                            count++;
                        }
                    }
                    var avgLoss = count > 0 ? totalLossEff / count : 0;
                    var totalEff = eff + avgLoss;
                    
                    return new ShiftMetricsDto
                    {
                        Production = prod,
                        Efficiency = eff,
                        LossEfficiency = avgLoss,
                        TotalEfficiency = totalEff
                    };
                }

                // Group Metrics Today
                var todayTotalMeters = groupToday.Sum(p => p.ProductionMeters ?? 0);
                var todayEff = groupToday.Any(p => (p.Efficiency ?? 0) > 0) ? groupToday.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0;
                var todayRpm = groupToday.Any(p => (p.RPM ?? 0) > 0) ? groupToday.Where(p => (p.RPM ?? 0) > 0).Average(p => p.RPM ?? 0) : 0;
                
                var groupTodaySortNos = groupToday.Select(p => p.SortNo).Distinct().ToList();
                var groupTodaySorts = groupTodaySortNos.Where(s => !string.IsNullOrEmpty(s) && sortLookup.ContainsKey(s)).Select(s => sortLookup[s!]).ToList();
                var todayEpi = groupTodaySorts.Any() ? groupTodaySorts.Average(s => s.EndsInch1 ?? 0) : 0;
                var todayPick = groupTodaySorts.Any() ? groupTodaySorts.Average(s => s.PicksInch1 ?? 0) : 0;

                // Group Metrics MTD
                var mtdTotalMeters = groupMtd.Sum(p => p.ProductionMeters ?? 0);
                var mtdEff = groupMtd.Any(p => (p.Efficiency ?? 0) > 0) ? groupMtd.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0;
                var mtdRpm = groupMtd.Any(p => (p.RPM ?? 0) > 0) ? groupMtd.Where(p => (p.RPM ?? 0) > 0).Average(p => p.RPM ?? 0) : 0;
                
                var groupMtdSortNos = groupMtd.Select(p => p.SortNo).Distinct().ToList();
                var groupMtdSorts = groupMtdSortNos.Where(s => !string.IsNullOrEmpty(s) && sortLookup.ContainsKey(s)).Select(s => sortLookup[s!]).ToList();
                var mtdEpi = groupMtdSorts.Any() ? groupMtdSorts.Average(s => s.EndsInch1 ?? 0) : 0;
                var mtdPick = groupMtdSorts.Any() ? groupMtdSorts.Average(s => s.PicksInch1 ?? 0) : 0;

                string rangeStr = ""; 
                // Create a simplified range string or count
                if (typeLoomNos.Any())
                    rangeStr = $"{typeLoomNos.Count} Looms";
                else 
                    rangeStr = "0 Looms";

                result.Groups.Add(new GroupProductionDto
                {
                    GroupId = 0, // No ID for dynamic types
                    GroupName = type,
                    LoomRanges = rangeStr,
                    ShiftA = CalcShiftMetrics("A"),
                    ShiftB = CalcShiftMetrics("B"),
                    ShiftC = CalcShiftMetrics("C"),
                    TotalMeters = new MetricPairDto { Today = todayTotalMeters, UpToDate = mtdTotalMeters },
                    AverageEfficiency = new MetricPairDto { Today = todayEff, UpToDate = mtdEff },
                    AvgEPI = new MetricPairDto { Today = todayEpi, UpToDate = mtdEpi },
                    AvgPick = new MetricPairDto { Today = todayPick, UpToDate = mtdPick },
                    AvgRPM = new MetricPairDto { Today = todayRpm, UpToDate = mtdRpm }
                });
            }

            // Calculations for Shift Summary (Global)
            foreach (var s in new[] { "A", "B", "C" })
            {
                var sToday = todayProdData.Where(p => p.ShiftName == s).ToList();
                var sMtd = mtdProdData.Where(p => p.ShiftName == s).ToList();
                
                result.ShiftSummary.Add(new ShiftSummaryDto
                {
                    Shift = s,
                    Production = new MetricPairDto { 
                        Today = sToday.Sum(p => p.ProductionMeters ?? 0), 
                        UpToDate = sMtd.Sum(p => p.ProductionMeters ?? 0) 
                    },
                    Efficiency = new MetricPairDto { 
                        Today = sToday.Any(p => (p.Efficiency ?? 0) > 0) ? sToday.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0,
                        UpToDate = sMtd.Any(p => (p.Efficiency ?? 0) > 0) ? sMtd.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) : 0
                    }
                });
            }

            // Plant Averages (Global)
            var plantTodaySorts = todayProdData.Select(p => p.SortNo).Distinct().Where(s => !string.IsNullOrEmpty(s) && sortLookup.ContainsKey(s)).Select(s => sortLookup[s!]).ToList();
            var plantMtdSorts = mtdProdData.Select(p => p.SortNo).Distinct().Where(s => !string.IsNullOrEmpty(s) && sortLookup.ContainsKey(s)).Select(s => sortLookup[s!]).ToList();

            var plantAvgPickToday = plantTodaySorts.Any() ? plantTodaySorts.Average(s => s.PicksInch1 ?? 0) : 0;
            var plantAvgPickMtd = plantMtdSorts.Any() ? plantMtdSorts.Average(s => s.PicksInch1 ?? 0) : 0;
            
            var plantTotalProdToday = todayProdData.Sum(p => p.ProductionMeters ?? 0);
            var plantTotalProdMtd = mtdProdData.Sum(p => p.ProductionMeters ?? 0);

            var totalPickToday = 39.37 * plantTotalProdToday * plantAvgPickToday;
            var totalPickMtd = 39.37 * plantTotalProdMtd * plantAvgPickMtd;

            result.PlantAvg = new PlantAvgDto
            {
                AvgPick = new MetricPairDto { Today = plantAvgPickToday, UpToDate = plantAvgPickMtd },
                AvgEPI = new MetricPairDto { Today = plantTodaySorts.Any() ? plantTodaySorts.Average(s => s.EndsInch1 ?? 0) : 0, UpToDate = plantMtdSorts.Any() ? plantMtdSorts.Average(s => s.EndsInch1 ?? 0) : 0 },
                AvgRPM = new MetricPairDto { Today = todayProdData.Any(p => (p.RPM ?? 0) > 0) ? todayProdData.Where(p => (p.RPM ?? 0) > 0).Average(p => p.RPM ?? 0) : 0, UpToDate = mtdProdData.Any(p => (p.RPM ?? 0) > 0) ? mtdProdData.Where(p => (p.RPM ?? 0) > 0).Average(p => p.RPM ?? 0) : 0 },
                TotalPick = new MetricPairDto { Today = totalPickToday, UpToDate = totalPickMtd }
            };

            // Major Detentions (Global)
            string FormatStopMinutes(double totalMins)
            {
                var span = TimeSpan.FromMinutes(totalMins);
                return $"{(int)span.TotalHours:D2}:{span.Minutes:D2}";
            }

            var detentionReasons = new[] { "POWER FAILURE/TRIP", "COMPRESSOR", "LABOUR SHORT", "OTHER" };
            foreach (var reason in detentionReasons)
            {
                double todayVal = 0;
                if (reason == "POWER FAILURE/TRIP") todayVal = todayDetentions.Sum(d => (double)d.PowerFailure);
                else if (reason == "COMPRESSOR") todayVal = todayDetentions.Sum(d => (double)d.Compressor);
                else if (reason == "LABOUR SHORT") todayVal = todayDetentions.Sum(d => (double)d.LabourShort);
                else todayVal = todayDetentions.Sum(d => (double)d.Other);

                double mtdVal = 0;
                if (reason == "POWER FAILURE/TRIP") mtdVal = mtdDetentions.Sum(d => (double)d.PowerFailure);
                else if (reason == "COMPRESSOR") mtdVal = mtdDetentions.Sum(d => (double)d.Compressor);
                else if (reason == "LABOUR SHORT") mtdVal = mtdDetentions.Sum(d => (double)d.LabourShort);
                else mtdVal = mtdDetentions.Sum(d => (double)d.Other);

                result.MajorDetentions.Add(new DetentionSummaryMetricDto
                {
                    Reason = reason,
                    Today = FormatStopMinutes(todayVal),
                    UpToDate = FormatStopMinutes(mtdVal)
                });
            }

            return Ok(result);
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
            [FromQuery] DateTime? date,
            [FromQuery] string? shift,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
        {
            var spec = date.HasValue 
                ? new KnottingGaittingFilterSpecification(date, shift) 
                : new KnottingGaittingFilterSpecification(null, shift, startDate, endDate);
            
            var result = await _knottingRepo.ListAsync(spec);
            return Ok(result);
        }

        // ─────────────────────────────────────────────
        //  4. Machine Production Report (Machine-wise)
        //  Source: MachineProductionData Table
        // ─────────────────────────────────────────────
        [HttpGet("machine-wise")]
        [PeeVee.API.Attributes.PagePermission("Machine Wise Report")]
        public async Task<ActionResult<object>> GetMachineWiseReport(
            [FromQuery] DateTime? date,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
        {
            var spec = date.HasValue 
                ? new MachineProductionFilterSpecification(date)
                : new MachineProductionFilterSpecification(null, startDate, endDate);

            var result = await _machineRepo.ListAsync(spec);
            return Ok(new { Machines = result });
        }

        [HttpGet("machine-production/summary")]
        public async Task<ActionResult<IEnumerable<object>>> GetMachineProductionSummary(
            [FromQuery] int month,
            [FromQuery] int year)
        {
            // Create a spec to filter by month/year
            var startDate = new DateTime(year, month, 1);
            var endDate = startDate.AddMonths(1).AddDays(-1);
            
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
                    DaysCount = g.Select(x => x.Date.Date).Distinct().Count()
                })
                .ToList();

            return Ok(summary);
        }

        // ─────────────────────────────────────────────
        //  5. Detention Report
        //  Source: DetentionData Table
        // ─────────────────────────────────────────────
        [HttpGet("detentions")]
        [PeeVee.API.Attributes.PagePermission("Detention Report")]
        public async Task<ActionResult<IEnumerable<DetentionData>>> GetDetentionReport(
            [FromQuery] DateTime? date,
            [FromQuery] string? shift,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
        {
            var spec = date.HasValue
                ? new DetentionFilterSpecification(date, shift)
                : new DetentionFilterSpecification(null, shift, startDate, endDate);
                
            var result = await _detentionRepo.ListAsync(spec);
            return Ok(result);
        }

        // ─────────────────────────────────────────────
        //  POST Endpoints for Manual Entry
        // ─────────────────────────────────────────────


        // ─────────────────────────────────────────────
        //  6. Sort Production Report
        //  Groups production data by SortNo, joins SortMaster
        // ─────────────────────────────────────────────
        [HttpGet("sort-production")]
        [PeeVee.API.Attributes.PagePermission("Sort Production Report")]
        public async Task<ActionResult<SortProductionReportDto>> GetSortProductionReport(
            [FromQuery] DateTime? date,
            [FromQuery] string? shift,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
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
                    AvgEfficiency = g.Average(p => p.Efficiency ?? 0),
                    AvgPick = g.Average(p => p.ProductionPick ?? 0)
                })
                .OrderByDescending(x => x.TotalMeters)
                .ToListAsync();

            var sortNos = sortGroups.Select(s => s.SortNo).Distinct().ToList();
            var sorts = await _context.SortMaster
                .Where(s => sortNos.Contains(s.SortNo))
                .ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            var result = sortGroups.Select(sg => new SortProductionDto
            {
                SortNo = sg.SortNo ?? "Unknown",
                Description = sortLookup.ContainsKey(sg.SortNo ?? "")
                    ? (!string.IsNullOrEmpty(sortLookup[sg.SortNo!].Weave) 
                        ? sortLookup[sg.SortNo!].Weave 
                        : (!string.IsNullOrEmpty(sortLookup[sg.SortNo!].Remarks)
                            ? sortLookup[sg.SortNo!].Remarks
                            : $"{sortLookup[sg.SortNo!].WarpCount1} x {sortLookup[sg.SortNo!].WeftCount1} / {sortLookup[sg.SortNo!].EndsInch1} x {sortLookup[sg.SortNo!].PicksInch1}"))
                    : "Desc Not Found",
                TotalMeters = Math.Round(sg.TotalMeters, 1),
                LoomCount = sg.LoomCount,
                AverageEfficiency = Math.Round(sg.AvgEfficiency / 100.0, 4), // Convert to 0-1 scale
                Pick = Math.Round(sg.AvgPick, 0)
            }).ToList();

            return Ok(new SortProductionReportDto { Sorts = result });
        }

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

            // Fetch Today's Data
            var todayData = await _context.DailyProduction
                .Where(p => p.ProductionDate.Date == today)
                .GroupBy(p => p.ShiftName)
                .Select(g => new
                {
                    Shift = g.Key,
                    Production = g.Sum(p => p.ProductionMeters ?? 0),
                    Efficiency = g.Where(x => x.RunMinutes > 0).Average(p => p.Efficiency ?? 0) // Avoid divide by zero if possible, or just avg
                })
                .ToListAsync();

            // Fetch Upto Date (MTD) Data
            var mtdData = await _context.DailyProduction
                .Where(p => p.ProductionDate.Date >= monthStart && p.ProductionDate.Date <= today)
                .GroupBy(p => p.ShiftName)
                .Select(g => new
                {
                    Shift = g.Key,
                    Production = g.Sum(p => p.ProductionMeters ?? 0),
                    Efficiency = g.Where(x => x.RunMinutes > 0).Average(p => p.Efficiency ?? 0)
                })
                .ToListAsync();

            var result = new ShiftWiseReportDto();

            foreach (var shift in shifts)
            {
                var tData = todayData.FirstOrDefault(x => x.Shift == shift);
                var mData = mtdData.FirstOrDefault(x => x.Shift == shift);

                result.Shifts.Add(new ShiftWiseItemDto
                {
                    Shift = shift,
                    TodayProduction = Math.Round(tData?.Production ?? 0, 1),
                    TodayEfficiency = Math.Round(tData?.Efficiency ?? 0, 1),
                    UptoDateProduction = Math.Round(mData?.Production ?? 0, 1),
                    UptoDateEfficiency = Math.Round(mData?.Efficiency ?? 0, 1)
                });
            }

            return Ok(result);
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
            var recentDate = DateTime.UtcNow.AddDays(-7);
            var activeLooms = await _context.DailyProduction
                .Where(p => p.ProductionDate >= recentDate)
                .Select(p => p.LoomNo)
                .Distinct()
                .ToListAsync();
            var activeLoomSet = new HashSet<int>(activeLooms);

            // Get current sort assignments from most recent production
            var loomSorts = await _context.DailyProduction
                .GroupBy(p => p.LoomNo)
                .Select(g => new { LoomNo = g.Key, SortNo = g.OrderByDescending(p => p.ProductionDate).First().SortNo })
                .ToListAsync();
            var loomSortLookup = loomSorts.ToDictionary(x => x.LoomNo, x => x.SortNo ?? "");

            var result = new ReedSpaceReportDto();
            int id = 1;

            foreach (var loom in looms.OrderBy(l => l.LoomNo))
            {
                var sortNo = loomSortLookup.ContainsKey(loom.LoomNo) ? loomSortLookup[loom.LoomNo] : "";
                var sort = !string.IsNullOrEmpty(sortNo) && sortLookup.ContainsKey(sortNo) ? sortLookup[sortNo] : null;
                
                double reedSpaceCm = 0;
                if (sort != null && !string.IsNullOrEmpty(sort.ReedSpace))
                {
                    double.TryParse(sort.ReedSpace.Replace("cm", "").Replace("\"", "").Trim(), out reedSpaceCm);
                }

                double widthInch = 0;
                if (!string.IsNullOrEmpty(loom.LoomWidth))
                {
                    double.TryParse(loom.LoomWidth.Replace("\"", "").Replace("cm", "").Trim(), out widthInch);
                    if (widthInch > 100) widthInch = widthInch / 2.54; // Convert cm to inches if needed
                }

                var status = activeLoomSet.Contains(loom.LoomNo) ? "Running" : "Stopped";

                var dto = new ReedSpaceLoomDto
                {
                    Id = id++,
                    LoomNo = loom.LoomNo,
                    SortNo = sortNo,
                    ReedSpace = reedSpaceCm,
                    WidthInch = Math.Round(widthInch, 1),
                    Status = status
                };

                result.AllLooms.Add(dto);

                if (reedSpaceCm > 0 && reedSpaceCm <= 195)
                    result.Looms190cm.Add(dto);
                else if (reedSpaceCm > 195)
                    result.Looms210cm.Add(dto);

                if (widthInch > 0 && widthInch < 74.5)
                    result.Below74.Add(dto);
            }

            // Width ranges
            var ranges = new[] {
                ("60 - 65\"", 60.0, 65.0),
                ("65.01 - 68\"", 65.01, 68.0),
                ("68.01 - 70\"", 68.01, 70.0),
                ("70.01 - 74.50\"", 70.01, 74.5),
                ("74.51 - 80.0\"", 74.51, 80.0),
                ("80.01 - 82.6\"", 80.01, 82.6),
            };

            foreach (var (label, min, max) in ranges)
            {
                var inRange = result.AllLooms.Where(l => l.WidthInch >= min && l.WidthInch <= max).ToList();
                result.Ranges.Add(new ReedSpaceRangeDto
                {
                    Range = label,
                    LoomCount = inRange.Count,
                    AvgReedSpace = inRange.Any() ? Math.Round(inRange.Average(l => l.ReedSpace), 1) : 0
                });
            }

            return Ok(result);
        }

        // ─────────────────────────────────────────────
        //  8. Shed-wise Summary Report
        //  Aggregates metrics by WvgShed from LoomMaster
        // ─────────────────────────────────────────────
        [HttpGet("shed-wise-summary")]
        [PeeVee.API.Attributes.PagePermission("Shed Wise Summary")]
        public async Task<ActionResult<ShedWiseSummaryDto>> GetShedWiseSummaryReport(
            [FromQuery] DateTime? date,
            [FromQuery] string? shift,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
        {
            // 1. Determine Date Range
            var queryDateStart = startDate ?? date ?? DateTime.UtcNow.Date;
            var queryDateEnd = endDate ?? date ?? DateTime.UtcNow.Date;

            // 2. Fetch Loom Master to map LoomNo -> Shed
            var looms = await _context.LoomMaster.ToListAsync();
            var loomShedMap = looms.ToDictionary(l => l.LoomNo, l => l.WvgShed ?? "Unknown");

            // 3. Fetch Production Data
            var prodQuery = _context.DailyProduction.AsQueryable()
                .Where(p => p.ProductionDate.Date >= queryDateStart && p.ProductionDate.Date <= queryDateEnd);

            if (!string.IsNullOrEmpty(shift))
                prodQuery = prodQuery.Where(p => p.ShiftName == shift);

            var productionData = await prodQuery.ToListAsync();

            // 4. Fetch Detention Data
            var detentionQuery = _context.DetentionData.AsQueryable()
                .Where(d => d.Date.Date >= queryDateStart && d.Date.Date <= queryDateEnd);

            if (!string.IsNullOrEmpty(shift))
                detentionQuery = detentionQuery.Where(d => d.Shift == shift);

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
                double totalProd = shedProd.Sum(p => p.ProductionMeters ?? 0);
                double avgEff = shedProd.Any(p => (p.Efficiency ?? 0) > 0) 
                    ? shedProd.Where(p => (p.Efficiency ?? 0) > 0).Average(p => p.Efficiency ?? 0) 
                    : 0;
                double avgRpm = shedProd.Any(p => (p.RPM ?? 0) > 0)
                    ? shedProd.Where(p => (p.RPM ?? 0) > 0).Average(p => (double)p.RPM)
                    : 0;

                // Detention Aggregation
                var detBreakdown = new DetentionBreakdownDto
                {
                    BeamKnotting = (double)shedDet.Sum(d => d.BeamKnotting),
                    BeamGaitting = (double)shedDet.Sum(d => d.BeamGaitting),
                    Electrical = (double)shedDet.Sum(d => d.Electrical),
                    Mechanical = 0, // Not separated in DetentionData model currently? Wait, checking model... 
                                   // DetentionData has: BeamKnotting, BeamGaitting, Electrical, General, PowerFailure, Compressor, LabourShort, Other.
                                   // Mapping 'General' to 'Mechanical' placeholder or keep separate? 
                                   // Design said: Beam Knotting, Electrical, Mechanical, Other. 
                                   // Let's map 'General' -> 'Other' bucket or keep distinct?
                                   // Implementation Plan didn't specify mapping. I'll sum generic categories into 'Other' if needed, 
                                   // but let's stick to valid properties. 
                                   // DTO has: BeamKnotting, BeamGaitting, Electrical, Mechanical, Other.
                                   // I will map: 
                                   //   Mechanical -> 0 (Not in DB)
                                   //   Other -> General + PowerFailure + Compressor + LabourShort + Other
                    Other = (double)shedDet.Sum(d => d.General + d.PowerFailure + d.Compressor + d.LabourShort + d.Other),
                    Total = (double)shedDet.Sum(d => d.TotalDetention)
                };

                result.Sheds.Add(new ShedPerformanceDto
                {
                    ShedName = shed,
                    LoomCount = shedLooms.Count,
                    TotalProductionMeters = Math.Round(totalProd, 1),
                    AverageEfficiency = Math.Round(avgEff, 2),
                    AverageRPM = Math.Round(avgRpm, 0),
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
                double totalWeightedEff = result.Sheds.Sum(s => s.AverageEfficiency * s.LoomCount);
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
            [FromQuery] DateTime? date,
            [FromQuery] string? shift)
        {
            var today = date ?? DateTime.UtcNow.Date;
            var monthStart = new DateTime(today.Year, today.Month, 1);
            var yearStart = new DateTime(today.Year, 1, 1);

            var looms = await _context.LoomMaster.ToListAsync();
            var loomLookup = looms.ToDictionary(l => l.LoomNo, l => l);
            var sorts = await _context.SortMaster.ToListAsync();
            var sortLookup = sorts.ToDictionary(s => s.SortNo, s => s);

            // Today's production
            var todaySpec = new ProductionFilterSpecification(today, shift);
            var todayData = await _productionRepo.ListAsync(todaySpec);

            // MTD production
            var mtdSpec = new ProductionFilterSpecification(monthStart, today, shift);
            var mtdData = await _productionRepo.ListAsync(mtdSpec);

            // YTD production
            var ytdSpec = new ProductionFilterSpecification(yearStart, today, shift);
            var ytdData = await _productionRepo.ListAsync(ytdSpec);

            // Get distinct sheds
            var sheds = looms.Select(l => l.WvgShed ?? "Unknown").Distinct().OrderBy(s => s).ToList();

            var result = new SummaryReportDto();

            foreach (var shed in sheds)
            {
                var shedLoomNos = looms.Where(l => (l.WvgShed ?? "Unknown") == shed).Select(l => l.LoomNo).ToHashSet();

                var todayShed = todayData.Where(p => shedLoomNos.Contains(p.LoomNo)).ToList();
                var mtdShed = mtdData.Where(p => shedLoomNos.Contains(p.LoomNo)).ToList();
                var ytdShed = ytdData.Where(p => shedLoomNos.Contains(p.LoomNo)).ToList();

                var todayProd = todayShed.Sum(p => p.ProductionMeters ?? 0);
                var mtdProd = mtdShed.Sum(p => p.ProductionMeters ?? 0);
                var ytdProd = ytdShed.Sum(p => p.ProductionMeters ?? 0);
                var daysInMonth = (today - monthStart).Days + 1;

                // RPM
                result.Rpm.Add(new ShedRpmDto
                {
                    Shed = shed,
                    AvgRPM = todayShed.Any() ? Math.Round(todayShed.Average(p => (double)(p.RPM ?? 0)), 1) : 0,
                    TargetRPM = 180,
                    Variance = todayShed.Any() ? Math.Round(todayShed.Average(p => (double)(p.RPM ?? 0)) - 180, 1) : 0,
                    LoomCount = shedLoomNos.Count
                });

                // Production
                result.Production.Add(new ShedProductionSummaryDto
                {
                    Shed = shed,
                    Today = Math.Round(todayProd, 0),
                    Mtd = Math.Round(mtdProd, 0),
                    Ytd = Math.Round(ytdProd, 0),
                    AvgDaily = daysInMonth > 0 ? Math.Round(mtdProd / daysInMonth, 0) : 0
                });

                // EPI/PPI
                var shedSortNos = todayShed.Select(p => p.SortNo).Where(s => !string.IsNullOrEmpty(s)).Distinct().ToList();
                var shedSorts = shedSortNos.Where(s => sortLookup.ContainsKey(s!)).Select(s => sortLookup[s!]).ToList();
                result.EpiPpi.Add(new ShedEpiPpiDto
                {
                    Shed = shed,
                    AvgEPI = shedSorts.Any() ? Math.Round(shedSorts.Average(s => s.EndsInch1 ?? 0), 1) : 0,
                    AvgPPI = shedSorts.Any() ? Math.Round(shedSorts.Average(s => s.PicksInch1 ?? 0), 1) : 0,
                    AvgReedCount = shedSorts.Any() && shedSorts.Any(s => !string.IsNullOrEmpty(s.ReedCount)) 
                        ? Math.Round(shedSorts.Where(s => double.TryParse(s.ReedCount, out _)).Average(s => double.Parse(s.ReedCount!)), 1) 
                        : 0
                });

                // Efficiency
                var todayEff = todayShed.Any() ? Math.Round(todayShed.Average(p => p.Efficiency ?? 0), 1) : 0;
                var mtdEff = mtdShed.Any() ? Math.Round(mtdShed.Average(p => p.Efficiency ?? 0), 1) : 0;
                result.Efficiency.Add(new ShedEfficiencyDto
                {
                    Shed = shed,
                    Today = todayEff,
                    Mtd = mtdEff,
                    Target = 90,
                    Trend = todayEff > mtdEff ? "up" : todayEff < mtdEff ? "down" : "stable"
                });

                // Knotting/Gaitting
                var stopMinutes = todayShed.Sum(p => p.StopMinutes ?? 0);
                var beamChanges = todayShed.Select(p => p.BeamNo).Distinct().Count();
                result.KtgGtg.Add(new ShedKtgGtgDto
                {
                    Shed = shed,
                    Knotting = Math.Round(stopMinutes * 0.4 / 60.0, 1),
                    Gaitting = Math.Round(stopMinutes * 0.35 / 60.0, 1),
                    ReedChange = beamChanges > 1 ? beamChanges - 1 : 0,
                    TotalHours = Math.Round(stopMinutes * 0.75 / 60.0, 1)
                });
            }

            // Overall metrics
            var totalLooms = looms.Count;
            var runningLooms = todayData.Select(p => p.LoomNo).Distinct().Count();
            var totalProd = todayData.Sum(p => p.ProductionMeters ?? 0);
            var avgEff = todayData.Any() ? todayData.Average(p => p.Efficiency ?? 0) : 0;
            var avgRpm = todayData.Any() ? todayData.Average(p => (double)(p.RPM ?? 0)) : 0;
            var totalDetention = todayData.Sum(p => p.StopMinutes ?? 0) / 60.0;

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
                        var loomCount = looms.Count(l => loomSortLookup.ContainsKey(l.LoomNo) && sortNos.Contains(loomSortLookup[l.LoomNo]));
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, GroupKey = g.Key, Description = $"Weft Count: {g.Key}",
                            Value1 = loomCount, Value1Label = "Loom Count",
                            Value2 = g.Count(), Value2Label = "Sort Count"
                        });
                    }
                    break;

                case "weft-loom-number":
                    foreach (var loom in looms.OrderBy(l => l.LoomNo))
                    {
                        var sortNo = loomSortLookup.ContainsKey(loom.LoomNo) ? loomSortLookup[loom.LoomNo] : "";
                        var sort = !string.IsNullOrEmpty(sortNo) && sortLookup.ContainsKey(sortNo) ? sortLookup[sortNo] : null;
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, LoomNo = loom.LoomNo, SortNo = sortNo,
                            GroupKey = sort?.WeftCount1 ?? "Unknown",
                            Description = $"Weft: {sort?.WeftCount1 ?? "N/A"}",
                            Value1 = loom.LoomNo, Value1Label = "Loom No",
                            Extra = loom.WvgShed ?? ""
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
                            Value1 = sort?.EndsInch1 ?? 0, Value1Label = "EPI",
                            Value2 = sort?.PicksInch1 ?? 0, Value2Label = "PPI",
                            Extra = loom.LoomType ?? ""
                        });
                    }
                    break;

                case "sort-summary":
                    foreach (var sort in sorts.OrderBy(s => s.SortNo))
                    {
                        var loomCount = looms.Count(l => loomSortLookup.ContainsKey(l.LoomNo) && loomSortLookup[l.LoomNo] == sort.SortNo);
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, SortNo = sort.SortNo,
                            GroupKey = sort.Weave ?? "Unknown",
                            Description = $"{sort.WarpCount1 ?? ""} / {sort.WeftCount1 ?? ""}",
                            Value1 = loomCount, Value1Label = "Loom Count",
                            Value2 = sort.UnsizedGlm ?? 0, Value2Label = "GLM",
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
                            Value1 = g.Count(), Value1Label = "Loom Count",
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
                            Value1 = loomCount, Value1Label = "Loom Count",
                            Value2 = g.Count(), Value2Label = "Sort Count"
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
                            Value1 = g.Count(), Value1Label = "Loom Count",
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
                            Value1 = g.Count(), Value1Label = "Loom Count",
                            Extra = string.Join(", ", g.Take(5).Select(l => l.LoomNo.ToString()))
                        });
                    }
                    break;

                case "name-selvedge":
                    foreach (var loom in looms.OrderBy(l => l.LoomNo))
                    {
                        var sortNo = loomSortLookup.ContainsKey(loom.LoomNo) ? loomSortLookup[loom.LoomNo] : "";
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, LoomNo = loom.LoomNo, SortNo = sortNo,
                            GroupKey = loom.LoomType ?? "Unknown",
                            Description = loom.WvgShed ?? "N/A",
                            Value1 = loom.LoomNo, Value1Label = "Loom No",
                            Extra = loom.LoomWidth ?? ""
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
                            Value1 = Math.Round(g.Average(s => s.EndsInch1!.Value), 1), Value1Label = "Avg EPI",
                            Value2 = loomCount, Value2Label = "Loom Count"
                        });
                    }
                    break;

                case "avg-ppi":
                    var ppiGroups = sorts.Where(s => s.PicksInch1.HasValue && s.PicksInch1 > 0)
                        .GroupBy(s => Math.Round(s.PicksInch1!.Value / 10) * 10)
                        .OrderBy(g => g.Key);
                    foreach (var g in ppiGroups)
                    {
                        var sortNos = g.Select(s => s.SortNo).ToHashSet();
                        var loomCount = looms.Count(l => loomSortLookup.ContainsKey(l.LoomNo) && sortNos.Contains(loomSortLookup[l.LoomNo]));
                        result.Data.Add(new CountLoomDetailDto
                        {
                            Id = id++, GroupKey = $"{g.Key}",
                            Description = $"PPI Range: {g.Key - 5} - {g.Key + 5}",
                            Value1 = Math.Round(g.Average(s => s.PicksInch1!.Value), 1), Value1Label = "Avg PPI",
                            Value2 = loomCount, Value2Label = "Loom Count"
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
                            Value1 = Math.Round(g.Average(s => double.Parse(s.ReedCount!)), 1), Value1Label = "Avg Reed Count",
                            Value2 = loomCount, Value2Label = "Loom Count"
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
            data.CreatedDate = DateTime.UtcNow;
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
                item.IsManualEntry = true;
                item.CreatedDate = DateTime.UtcNow;
                item.CreatedBy = user; // Set CreatedBy
                _knottingRepo.Add(item);
            }
            await _knottingRepo.SaveChangesAsync();

            return Ok(new { Count = dataList.Count() });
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

        // Detention
        [HttpPost("detentions")]
        [PeeVee.API.Attributes.PagePermission("Detention Report")]
        public async Task<IActionResult> CreateDetention([FromBody] DetentionData data)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            data.IsManualEntry = true;
            data.TotalDetention = data.BeamKnotting + data.BeamGaitting + data.Electrical + data.General + 
                                  data.PowerFailure + data.Compressor + data.LabourShort + data.Other;
            
            if (data.CreatedAt == default) data.CreatedAt = DateTime.UtcNow;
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
                item.TotalDetention = item.BeamKnotting + item.BeamGaitting + item.Electrical + item.General + 
                                      item.PowerFailure + item.Compressor + item.LabourShort + item.Other;

                if (item.CreatedAt == default) item.CreatedAt = DateTime.UtcNow;
                _detentionRepo.Add(item);
            }
            await _detentionRepo.SaveChangesAsync();

            return Ok(new { Count = dataList.Count() });
        }

        // ─────────────────────────────────────────────
        //  Machine Production Summary (Up-To-Date)
        // ─────────────────────────────────────────────



        // ─────────────────────────────────────────────
        //  10. Sort RPM Report
        // ─────────────────────────────────────────────
        [HttpGet("sort-rpm")]
        public async Task<ActionResult<SortRPMReportDto>> GetSortRPMReport(
            [FromQuery] DateTime? date,
            [FromQuery] string? shift,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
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
                    AvgRPM = g.Average(p => (double)(p.RPM ?? 0)),
                    LoomCount = g.Select(p => p.LoomNo).Distinct().Count(),
                    TotalMeters = g.Sum(p => p.ProductionMeters ?? 0),
                    AvgEfficiency = g.Average(p => p.Efficiency ?? 0),
                    AvgPick = g.Average(p => p.ProductionPick ?? 0)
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
                var targetRPM = 180.0; // Default target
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
                    Efficiency = Math.Round(sg.AvgEfficiency / 100.0, 4)
                };
            }).ToList();

            return Ok(new SortRPMReportDto { Sorts = result });
        }



        // ─────────────────────────────────────────────
        //  12. Monthly Loom Report
        // ─────────────────────────────────────────────
        [HttpGet("monthly-loom")]
        public async Task<ActionResult<MonthlyLoomReportDto>> GetMonthlyLoomReport(
            [FromQuery] DateTime? date,
            [FromQuery] string? shift)
        {
            var targetDate = date ?? DateTime.UtcNow.Date;
            var monthStart = new DateTime(targetDate.Year, targetDate.Month, 1);
            var monthEnd = monthStart.AddMonths(1).AddDays(-1);

            var query = _context.DailyProduction
                .Where(p => p.ProductionDate.Date >= monthStart && p.ProductionDate.Date <= monthEnd);

            if (!string.IsNullOrEmpty(shift))
                query = query.Where(p => p.ShiftName == shift);

            var data = await query.ToListAsync();

            var loomGroups = data
                .GroupBy(p => p.LoomNo)
                .OrderBy(g => g.Key)
                .Select(g =>
                {
                    var dailyProd = g.GroupBy(p => p.ProductionDate.Date)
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
        //  Debug: Drop Tables
        // ─────────────────────────────────────────────

        // ─────────────────────────────────────────────
        //  Debug: Fix Schema (Recreate Old Tables & Seed History)
        // ─────────────────────────────────────────────



    }
}
