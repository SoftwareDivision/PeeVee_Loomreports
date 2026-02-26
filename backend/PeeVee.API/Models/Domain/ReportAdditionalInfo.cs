using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class ReportAdditionalInfo
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public DateOnly Date { get; set; }

        public string? Remarks { get; set; }

        public decimal PlantUnitToday { get; set; }

        public decimal PlantUnitUpToDate { get; set; }

        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    }
}
