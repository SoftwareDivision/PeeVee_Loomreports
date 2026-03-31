using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models.Domain
{
    public class LoomStatus
    {
        [Key]
        public int LoomStatusId { get; set; }

        [Required]
        public DateOnly ProductionDate { get; set; }

        [Required]
        public int LoomNo { get; set; }

        [Required]
        public string SortNo { get; set; } = string.Empty;
        
        [Required]
        public string Shift { get; set; } = "A"; // Default to shift A
        
        // EPI (Ends Per Inch) - from SortMaster.EndsInch1
        public decimal? EPI { get; set; }
        
        // PPI (Picks Per Inch) - from SortMaster.PicksInch1
        public decimal? PPI { get; set; }
        
        public string? Description { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }

        // Navigation Properties
        [ForeignKey("LoomNo")]
        public LoomMaster? LoomMaster { get; set; }

        [ForeignKey("SortNo")]
        public SortMaster? SortMaster { get; set; }
    }
}
