using PeeVee.API.Models.Domain;
using PeeVee.API.Models.DTOs;

namespace PeeVee.API.Repositories
{
    public interface IReportRepository
    {
        Task<List<DailyProduction>> GetDailyProductionAsync(ReportFilterDto filter);
        Task<int> GetDailyProductionCountAsync(ReportFilterDto filter);
        
        Task<List<MachineProductionData>> GetMachineProductionAsync(ReportFilterDto filter);
        Task<List<DetentionData>> GetDetentionDataAsync(ReportFilterDto filter);
        Task<List<KnottingGaittingData>> GetKnottingGaittingDataAsync(ReportFilterDto filter);
        
        Task<List<LoomMaster>> GetLoomsAsync();
        Task<List<SortMaster>> GetSortsAsync();
    }
}
