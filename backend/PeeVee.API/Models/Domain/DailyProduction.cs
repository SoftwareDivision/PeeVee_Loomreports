using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models.Domain
{
    public class DailyProduction
    {
        [Key]
        public int ProductionId { get; set; }

        [Required]
        public DateTime ProductionDate { get; set; }

        [Required]
        public string ShiftName { get; set; }

        [Required]
        public int LoomNo { get; set; }

        public string? SortNo { get; set; }
        public string? BeamNo { get; set; }
        public int? RPM { get; set; }
        public double? Efficiency { get; set; }
        public double? RunMinutes { get; set; }
        public double? StopMinutes { get; set; }
        public double? ProductionPick { get; set; }
        public double? ProductionMeters { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
