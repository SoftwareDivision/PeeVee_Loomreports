namespace PeeVee.API.Models.DTOs
{
    public class ReportResponseDto<T>
    {
        public List<T> Data { get; set; } = new List<T>();
        public int TotalRecords { get; set; }
        public int PageNumber { get; set; }
        public int PageSize { get; set; }
        public object? Summary { get; set; }
    }
}
