using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class DetentionReason
    {
        [Key]
        public int Id { get; set; }

        [Required]
        [MaxLength(100)]
        public required string ReasonName { get; set; }

        public int Sequence { get; set; } // For column ordering

        public bool ExcludeFromTotal { get; set; } // Flag to show below total

        public bool IsActive { get; set; } = true;
    }
}
