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
        public double? BeamKnotting { get; set; }
        public double? BeamGaitting { get; set; }
        public double? Electrical { get; set; }
        public double? General { get; set; }
        public double? PowerFailure { get; set; }
        public double? Compressor { get; set; }
        public double? LabourShort { get; set; }
        public double? Other { get; set; }
        public string? Remarks { get; set; }
        public bool IsManualEntry { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
