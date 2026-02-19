using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models.Domain
{
    public class FormulaMaster
    {
        [Key]
        public int Id { get; set; }

        [Required]
        [MaxLength(100)]
        public string Name { get; set; } = string.Empty; // e.g., "TotalPick"

        [Required]
        public string Expression { get; set; } = string.Empty; // e.g., "Production * Pick * 39.37"

        [Required]
        public DateTime EffectiveFrom { get; set; } // The date from which this formula version applies

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        [MaxLength(50)]
        public string? Scope { get; set; } // Null or Empty = Global, otherwise specific Report ID/Name

        [MaxLength(500)]
        public string? Description { get; set; }
    }
}
