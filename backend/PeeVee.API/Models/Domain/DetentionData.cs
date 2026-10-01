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
        public string Shift { get; set; } = string.Empty;

        [Required]
        public required string LoomNo { get; set; }

        public decimal? BeamKnotting { get; set; }
        public decimal? BeamGaitting { get; set; }
        public decimal? ReedChange { get; set; }
        public decimal? Electrical { get; set; }
        public decimal? Maintenance { get; set; }
        public decimal? ReKnotting { get; set; }
        public decimal? Other { get; set; }

        public decimal TotalDetention { get; set; } // Calculated

        public string? Remarks { get; set; }
        public bool IsManualEntry { get; set; }
        
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
