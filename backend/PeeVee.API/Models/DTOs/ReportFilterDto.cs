namespace PeeVee.API.Models.DTOs
{
    public class ReportFilterDto
    {
        public DateOnly? FromDate { get; set; }
        public DateOnly? ToDate { get; set; }
        public string? Shift { get; set; }
        public List<string>? LoomIds { get; set; }
        public List<string>? SortNos { get; set; }
        public string? Shed { get; set; }
        public string? SearchTerm { get; set; }
        public int PageNumber { get; set; } = 1;
        public int PageSize { get; set; } = 50;
    }
}
