using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using PeeVee.API.Models.DTOs;

namespace PeeVee.API.Repositories
{
    public class ReportRepository : IReportRepository
    {
        private readonly AppDbContext _context;

        public ReportRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task<List<DailyProduction>> GetDailyProductionAsync(ReportFilterDto filter)
        {
            var query = ApplyFilters(_context.DailyProduction.AsQueryable(), filter);
            return await query
                .OrderByDescending(p => p.ProductionDate)
                .Skip((filter.PageNumber - 1) * filter.PageSize)
                .Take(filter.PageSize)
                .ToListAsync();
        }

        public async Task<int> GetDailyProductionCountAsync(ReportFilterDto filter)
        {
            var query = ApplyFilters(_context.DailyProduction.AsQueryable(), filter);
            return await query.CountAsync();
        }

        public async Task<List<MachineProductionData>> GetMachineProductionAsync(ReportFilterDto filter)
        {
             var query = _context.MachineProductionData.AsQueryable();
             if (filter.FromDate.HasValue) query = query.Where(p => p.Date >= filter.FromDate.Value);
             if (filter.ToDate.HasValue) query = query.Where(p => p.Date <= filter.ToDate.Value);
             return await query.ToListAsync();
        }

        public async Task<List<DetentionData>> GetDetentionDataAsync(ReportFilterDto filter)
        {
             var query = _context.DetentionData.AsQueryable();
             if (filter.FromDate.HasValue) query = query.Where(p => p.Date >= filter.FromDate.Value);
             if (filter.ToDate.HasValue) query = query.Where(p => p.Date <= filter.ToDate.Value);
             return await query.ToListAsync();
        }
        
        public async Task<List<KnottingGaittingData>> GetKnottingGaittingDataAsync(ReportFilterDto filter)
        {
             var query = _context.KnottingGaittingData.AsQueryable();
             if (filter.FromDate.HasValue) query = query.Where(p => p.Date >= filter.FromDate.Value);
             if (filter.ToDate.HasValue) query = query.Where(p => p.Date <= filter.ToDate.Value);
             return await query.ToListAsync();
        }

        public async Task<List<LoomMaster>> GetLoomsAsync() => await _context.LoomMaster.ToListAsync();
        public async Task<List<SortMaster>> GetSortsAsync() => await _context.SortMaster.ToListAsync();

        private IQueryable<DailyProduction> ApplyFilters(IQueryable<DailyProduction> query, ReportFilterDto filter)
        {
            if (filter.FromDate.HasValue)
                query = query.Where(p => p.ProductionDate.Date >= filter.FromDate.Value.Date);
            
            if (filter.ToDate.HasValue)
                query = query.Where(p => p.ProductionDate.Date <= filter.ToDate.Value.Date);
                
            if (!string.IsNullOrEmpty(filter.Shift))
                query = query.Where(p => p.ShiftName == filter.Shift);

            if (filter.LoomIds?.Any() == true)
                query = query.Where(p => filter.LoomIds.Contains(p.LoomNo));
                
            if (filter.SortNos?.Any() == true)
                query = query.Where(p => p.SortNo != null && filter.SortNos.Contains(p.SortNo));

            return query;
        }
    }
}
