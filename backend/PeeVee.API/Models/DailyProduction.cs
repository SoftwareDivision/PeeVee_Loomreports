using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models
{
    public class DailyProduction
    {
        [Key]
        public int ProductionId { get; set; }

        public DateTime ProductionDate { get; set; }
        public string ShiftName { get; set; } = string.Empty;
        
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
