using PeeVee.API.Models.DTOs;

namespace PeeVee.API.Services
{
    public interface IReportService
    {
        Task<ReportResponseDto<dynamic>> GetProductionReportAsync(ReportFilterDto filter);
        Task<ReportResponseDto<dynamic>> GetMachineWiseReportAsync(ReportFilterDto filter);
        Task<ReportResponseDto<dynamic>> GetDetentionReportAsync(ReportFilterDto filter);
        Task<ReportResponseDto<dynamic>> GetKnottingGaittingReportAsync(ReportFilterDto filter);
    }
}
