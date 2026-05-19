using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models.Domain
{
    public class DailyProduction
    {
        [Key]
        public int ProductionId { get; set; }

        [Required]
        public DateOnly ProductionDate { get; set; }

        [Required]
        public required string ShiftName { get; set; }

        [Required]
        public required string LoomNo { get; set; }

        public string? SortNo { get; set; }
        public string? BeamNo { get; set; }
        public int? RPM { get; set; }
        public decimal? Efficiency { get; set; }
        public decimal? RunMinutes { get; set; }
        public decimal? StopMinutes { get; set; }
        public decimal? ProductionPick { get; set; }
        public decimal? ProductionMeters { get; set; }

        [Column(TypeName = "decimal(18, 2)")]
        public decimal? EPI { get; set; }

        [Column(TypeName = "decimal(18, 2)")]
        public decimal? PPI { get; set; }

        [Column(TypeName = "decimal(18, 2)")]
        public decimal? WarpCmpf { get; set; }

        [Column(TypeName = "decimal(18, 2)")]
        public decimal? WeftCmpf { get; set; }

        [Column(TypeName = "decimal(18, 2)")]
        public decimal? TotalCmpf { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
