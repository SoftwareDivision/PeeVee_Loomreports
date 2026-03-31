namespace PeeVee.API.DTOs
{
    public class LoomStatusDto
    {
        public int LoomStatusId { get; set; }
        public DateOnly ProductionDate { get; set; }
        public string Shift { get; set; } = "A";
        public int LoomNo { get; set; }
        public string SortNo { get; set; } = string.Empty;
        public decimal? EPI { get; set; }
        public decimal? PPI { get; set; }
        public string? Description { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? UpdatedAt { get; set; }
        
        // Navigation properties (optional)
        public string? LoomShed { get; set; }
        public string? LoomType { get; set; }
    }

    public class CreateUpdateLoomStatusDto
    {
        public DateOnly ProductionDate { get; set; }
        public string Shift { get; set; } = "A";
        public int LoomNo { get; set; }
        public string SortNo { get; set; } = string.Empty;
        public decimal? EPI { get; set; }
        public decimal? PPI { get; set; }
        public string? Description { get; set; }
    }

    public class LoomStatusWithDetailsDto : LoomStatusDto
    {
        public SortMasterDto? SortDetails { get; set; }
    }

    public class SortMasterDto
    {
        public int SortId { get; set; }
        public string SortNo { get; set; } = string.Empty;
        public decimal? EndsInch1 { get; set; }
        public decimal? PicksInch1 { get; set; }
        public string? Weave { get; set; }
        public string? HsnCode { get; set; }
    }
}
