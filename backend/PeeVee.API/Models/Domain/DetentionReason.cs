using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class DetentionReason
    {
        [Key]
        public int Id { get; set; }

        [Required]
        [MaxLength(100)]
        public string ReasonName { get; set; }

        public int Sequence { get; set; } // For column ordering

        public bool IsActive { get; set; } = true;
    }
}
