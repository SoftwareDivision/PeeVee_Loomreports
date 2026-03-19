using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class DetentionData
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public DateOnly Date { get; set; }

        [Required]
        public required string Shift { get; set; }

        [Required]
        public required string LoomNo { get; set; }

        public decimal? BeamKnotting { get; set; }
        public decimal? BeamGaitting { get; set; }
        public decimal? ReedChange { get; set; }
        public decimal? Electrical { get; set; }
        public decimal? Maintenance { get; set; }
        public decimal? General { get; set; }
        public decimal? PowerFailure { get; set; }
        public decimal? Compressor { get; set; }
        public decimal? LabourShort { get; set; }
        public decimal? Other { get; set; }

        public decimal TotalDetention { get; set; } // Calculated

        public string? Remarks { get; set; }
        public bool IsManualEntry { get; set; }
        
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
