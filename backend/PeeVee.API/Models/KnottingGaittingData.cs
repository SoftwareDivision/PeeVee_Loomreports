using System;
using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models
{
    public class KnottingGaittingData
    {
        [Key]
        public int Id { get; set; }
        public DateTime Date { get; set; }
        public string Shift { get; set; } = string.Empty;
        public int LoomNo { get; set; }
        public string? ActivityType { get; set; }
        public decimal? TimeHours { get; set; }
        public string? Remarks { get; set; }
        public bool IsManualEntry { get; set; }
    }
}
