using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using System.Text.RegularExpressions;

namespace PeeVee.API.Services
{
    public interface IPostgresLiveSyncService
    {
        Task<int> SyncLatestAsync(CancellationToken cancellationToken = default);
    }

    public class PostgresLiveSyncService : BackgroundService, IPostgresLiveSyncService
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<PostgresLiveSyncService> _logger;
        private readonly TimeSpan _pollInterval = TimeSpan.FromMinutes(15);

        public PostgresLiveSyncService(
            IServiceScopeFactory scopeFactory,
            ILogger<PostgresLiveSyncService> logger)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            // Initial delay to let application start up cleanly
            await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    _logger.LogInformation("[PostgresLiveSync] Checking for new records from PostgreSQL...");
                    var count = await SyncLatestAsync(stoppingToken);
                    if (count > 0)
                    {
                        _logger.LogInformation($"[PostgresLiveSync] Successfully synchronized {count} new records from PostgreSQL.");
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "[PostgresLiveSync] Error during background synchronization.");
                }

                try
                {
                    await Task.Delay(_pollInterval, stoppingToken);
                }
                catch (OperationCanceledException)
                {
                    break;
                }
            }
        }

        public async Task<int> SyncLatestAsync(CancellationToken cancellationToken = default)
        {
            using var scope = _scopeFactory.CreateScope();
            var appDb = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var ppcDb = scope.ServiceProvider.GetRequiredService<PpcDbContext>();

            // 1. Get latest date in DailyProduction
            var maxDailyDate = await appDb.DailyProduction
                .MaxAsync(p => (DateOnly?)p.ProductionDate, cancellationToken);

            var syncFromDate = maxDailyDate?.ToDateTime(TimeOnly.MinValue) ?? DateTime.UtcNow.AddMonths(-6);

            // 2. Fetch new records from PostgreSQL LoomProductions
            var newRecords = await ppcDb.LoomProductions
                .AsNoTracking()
                .Where(p => p.productiondate != null && p.productiondate.Value >= syncFromDate)
                .OrderBy(p => p.productiondate)
                .ToListAsync(cancellationToken);

            if (!newRecords.Any())
            {
                return 0;
            }

            // 3. Load SortMaster lookup for EPI and PPI
            var sortLookup = await appDb.SortMaster
                .AsNoTracking()
                .Where(s => s.EndsInch1 != null || s.PicksInch1 != null)
                .ToDictionaryAsync(
                    s => s.SortNo.Trim(),
                    s => new { Epi = s.EndsInch1, Ppi = s.PicksInch1 },
                    StringComparer.OrdinalIgnoreCase,
                    cancellationToken);

            // 4. Query existing keys in DailyProduction for this date range to prevent duplicates
            var minNewDate = DateOnly.FromDateTime(newRecords.Min(r => r.productiondate!.Value));
            var existingKeys = await appDb.DailyProduction
                .AsNoTracking()
                .Where(p => p.ProductionDate >= minNewDate)
                .Select(p => new { p.ProductionDate, p.LoomNo, p.SortNo, p.BeamNo })
                .ToHashSetAsync(cancellationToken);

            var toInsert = new List<DailyProduction>();
            var now = DateTime.UtcNow;

            foreach (var rec in newRecords)
            {
                if (rec.productiondate == null) continue;

                var pDate = DateOnly.FromDateTime(rec.productiondate.Value);
                var rawLoom = (rec.loom ?? string.Empty).Trim();
                var cleanLoom = int.TryParse(rawLoom, out var loomNum) ? loomNum.ToString() : rawLoom;
                var sortNo = (rec.sort ?? string.Empty).Trim();
                var beamNo = (rec.beam ?? string.Empty).Trim();

                var key = new { ProductionDate = pDate, LoomNo = cleanLoom, SortNo = sortNo, BeamNo = beamNo };
                if (existingKeys.Contains(key)) continue;

                var rpm = rec.rpm.HasValue ? (int)Math.Round(rec.rpm.Value) : 0;
                var eff = rec.efficiency.HasValue ? Math.Round((decimal)rec.efficiency.Value, 2) : 0m;
                var mtr = rec.productionmtr.HasValue ? Math.Round((decimal)rec.productionmtr.Value, 2) : 0m;

                var runMin = Math.Round(480m * (eff / 100m), 2);
                var stopMin = Math.Max(0m, Math.Round(480m - runMin, 2));

                decimal? epi = null;
                decimal? ppi = null;
                if (sortLookup.TryGetValue(sortNo, out var specs))
                {
                    epi = specs.Epi;
                    ppi = specs.Ppi;
                }

                var ppiVal = ppi ?? 60m;
                var picks = Math.Round((mtr * 100m * ppiVal) / 2.54m, 1);

                toInsert.Add(new DailyProduction
                {
                    ProductionDate = pDate,
                    ShiftName = "A",
                    LoomNo = cleanLoom,
                    SortNo = sortNo,
                    BeamNo = beamNo,
                    RPM = rpm,
                    Efficiency = eff,
                    RunMinutes = runMin,
                    StopMinutes = stopMin,
                    ProductionPick = picks,
                    ProductionMeters = mtr,
                    EPI = epi,
                    PPI = ppi,
                    CreatedAt = now
                });

                existingKeys.Add(key);
            }

            if (!toInsert.Any())
            {
                return 0;
            }

            // 5. Batch save DailyProduction in chunks of 2,000
            var chunkSize = 2000;
            for (int i = 0; i < toInsert.Count; i += chunkSize)
            {
                var chunk = toInsert.Skip(i).Take(chunkSize).ToList();
                await appDb.DailyProduction.AddRangeAsync(chunk, cancellationToken);
                await appDb.SaveChangesAsync(cancellationToken);
            }

            // 6. Also create SortAssignmentSnapshots for new records so Sort Wise reports work seamlessly
            try
            {
                var fullSorts = await appDb.SortMaster.AsNoTracking().ToDictionaryAsync(s => s.SortNo.Trim(), StringComparer.OrdinalIgnoreCase, cancellationToken);
                var snapGroups = toInsert
                    .GroupBy(p => new { p.ProductionDate, p.LoomNo, p.ShiftName })
                    .Select(g => g.First())
                    .ToList();

                var newSnaps = new List<SortAssignmentSnapshot>();
                foreach (var p in snapGroups)
                {
                    fullSorts.TryGetValue(p.SortNo, out var sm);
                    newSnaps.Add(new SortAssignmentSnapshot
                    {
                        ProductionDate = p.ProductionDate,
                        ShiftName = p.ShiftName,
                        LoomNo = p.LoomNo,
                        SortNo = p.SortNo,
                        WarpCount1 = sm?.WarpCount1,
                        WarpYarnType1 = sm?.WarpYarnType1,
                        WarpMaterial1 = sm?.WarpMaterial1,
                        WarpBlendPer1 = sm?.WarpBlendPer1,
                        WarpCount2 = sm?.WarpCount2,
                        WarpYarnType2 = sm?.WarpYarnType2,
                        WarpMaterial2 = sm?.WarpMaterial2,
                        WarpBlendPer2 = sm?.WarpBlendPer2,
                        WeftCount1 = sm?.WeftCount1,
                        WeftYarnType1 = sm?.WeftYarnType1,
                        WeftMaterial1 = sm?.WeftMaterial1,
                        WeftBlendPer1 = sm?.WeftBlendPer1,
                        WeftCount2 = sm?.WeftCount2,
                        WeftYarnType2 = sm?.WeftYarnType2,
                        WeftMaterial2 = sm?.WeftMaterial2,
                        WeftBlendPer2 = sm?.WeftBlendPer2,
                        WeftCount3 = sm?.WeftCount3,
                        WeftYarnType3 = sm?.WeftYarnType3,
                        WeftMaterial3 = sm?.WeftMaterial3,
                        WeftBlendPer3 = sm?.WeftBlendPer3,
                        EndsInch1 = sm?.EndsInch1,
                        EndsInch2 = sm?.EndsInch2,
                        ReedCount = sm?.ReedCount,
                        NoOfEndsDent = sm?.NoOfEndsDent,
                        PicksInch1 = sm?.PicksInch1,
                        PicksInch2 = sm?.PicksInch2,
                        PicksInch3 = sm?.PicksInch3,
                        ReedSpace = sm?.ReedSpace,
                        Weave = sm?.Weave,
                        Direction = sm?.Direction,
                        UnsizedGlm = sm?.UnsizedGlm,
                        UnsizedGsm = sm?.UnsizedGsm,
                        HsnCode = sm?.HsnCode,
                        Remarks = sm?.Remarks,
                        CreatedAt = now
                    });
                }

                for (int i = 0; i < newSnaps.Count; i += chunkSize)
                {
                    var chunk = newSnaps.Skip(i).Take(chunkSize).ToList();
                    await appDb.SortAssignmentSnapshots.AddRangeAsync(chunk, cancellationToken);
                    await appDb.SaveChangesAsync(cancellationToken);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "[PostgresLiveSync] Could not generate snapshots for synced records.");
            }

            return toInsert.Count;
        }
    }
}
