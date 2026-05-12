using System;
using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class HardWasteEntry
    {
        [Key]
        public int Id { get; set; }
        
        [Required]
        public DateTime Date { get; set; }
        
        [Required]
        [MaxLength(50)]
        public string Category { get; set; } // Loom, Leasing, Drawing, Plastic
        
        [Required]
        [MaxLength(50)]
        public string UnitName { get; set; } // W-1, W-2, L-1, D-1, etc.
        
        public decimal Weight { get; set; }
    }
}
