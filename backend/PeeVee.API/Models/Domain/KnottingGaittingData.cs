using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class KnottingGaittingData
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public DateOnly Date { get; set; }

        public string? Shift { get; set; }

        [Required]
        public required string LoomNo { get; set; }

        [Required]
        public required string Category { get; set; } // Previously ActivityType

        public decimal TimeHours { get; set; }

        public string? Remarks { get; set; }
        public bool IsManualEntry { get; set; }

        public string? CreatedBy { get; set; }
        public DateTime CreatedDate { get; set; } = DateTime.UtcNow;
    }
}
