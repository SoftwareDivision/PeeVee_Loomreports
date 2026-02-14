using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class KnottingGaittingData
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public DateTime Date { get; set; }

        public string? Shift { get; set; }

        [Required]
        public int LoomNo { get; set; }

        [Required]
        public string ActivityType { get; set; }

        public decimal TimeHours { get; set; }

        public string? Remarks { get; set; }
        public bool IsManualEntry { get; set; }
    }
}
