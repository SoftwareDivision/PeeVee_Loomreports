namespace PeeVee.API.DTOs
{
    public class MajorDetentionInputDto
    {
        public DateOnly Date { get; set; }
        public required string Shift { get; set; }
        public string? Mode { get; set; } // "group" or "loomType"
        public List<GroupDetentionEntryDto> Entries { get; set; } = new();
    }

    public class GroupDetentionEntryDto
    {
        public int? GroupId { get; set; }
        public string? LoomType { get; set; }
        
        [System.ComponentModel.DataAnnotations.Required]
        public List<DetentionValueDto> Detentions { get; set; } = new();
    }

    public class DetentionValueDto
    {
        public int ReasonId { get; set; }
        public double Minutes { get; set; }
    }
}
