using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models.Domain
{
    public class MajorDetentionEntry
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public DateOnly Date { get; set; }

        [Required]
        [MaxLength(10)]
        public string Shift { get; set; } = string.Empty; // "A", "B", "C"

        [Required]
        public int? GroupId { get; set; }

        [ForeignKey("GroupId")]
        public LoomGroups? Group { get; set; }  // nullable so EF won't require it when inserting
        
        [MaxLength(50)]
        public string? LoomType { get; set; }

        [Required]
        public int DetentionReasonId { get; set; }

        [ForeignKey("DetentionReasonId")]
        public DetentionReason? Reason { get; set; }  // nullable so EF won't require it when inserting

        public double Minutes { get; set; }
        
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
