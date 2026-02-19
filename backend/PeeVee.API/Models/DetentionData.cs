using System;
using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models
{
    public class DetentionData
    {
        [Key]
        public int Id { get; set; }
        public DateTime Date { get; set; }
        public string Shift { get; set; } = string.Empty;
        public int LoomNo { get; set; }
        public decimal? BeamKnotting { get; set; }
        public decimal? BeamGaitting { get; set; }
        public decimal? Electrical { get; set; }
        public decimal? General { get; set; }
        public decimal? PowerFailure { get; set; }
        public decimal? Compressor { get; set; }
        public decimal? LabourShort { get; set; }
        public decimal? Other { get; set; }
        public string? Remarks { get; set; }
        public bool IsManualEntry { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
