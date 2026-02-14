using PeeVee.API.Models.DTOs;
using PeeVee.API.Repositories;

namespace PeeVee.API.Services
{
    public class ReportService : IReportService
    {
        private readonly IReportRepository _repository;

        public ReportService(IReportRepository repository)
        {
            _repository = repository;
        }

        public async Task<ReportResponseDto<dynamic>> GetProductionReportAsync(ReportFilterDto filter)
        {
            var data = await _repository.GetDailyProductionAsync(filter);
            var count = await _repository.GetDailyProductionCountAsync(filter);
            
            return new ReportResponseDto<dynamic>
            {
                Data = data.Cast<dynamic>().ToList(),
                TotalRecords = count,
                PageNumber = filter.PageNumber,
                PageSize = filter.PageSize
            };
        }
        
        public async Task<ReportResponseDto<dynamic>> GetMachineWiseReportAsync(ReportFilterDto filter)
        {
            var data = await _repository.GetMachineProductionAsync(filter);
            return new ReportResponseDto<dynamic> { Data = data.Cast<dynamic>().ToList(), TotalRecords = data.Count };
        }

        public async Task<ReportResponseDto<dynamic>> GetDetentionReportAsync(ReportFilterDto filter)
        {
            var data = await _repository.GetDetentionDataAsync(filter);
            return new ReportResponseDto<dynamic> { Data = data.Cast<dynamic>().ToList(), TotalRecords = data.Count };
        }

        public async Task<ReportResponseDto<dynamic>> GetKnottingGaittingReportAsync(ReportFilterDto filter)
        {
            var data = await _repository.GetKnottingGaittingDataAsync(filter);
            return new ReportResponseDto<dynamic> { Data = data.Cast<dynamic>().ToList(), TotalRecords = data.Count };
        }
    }
}
