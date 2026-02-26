using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class MachineProductionData
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public DateOnly Date { get; set; }

        [Required]
        public required string MachineName { get; set; }

        public decimal ShiftA { get; set; }
        public decimal ShiftB { get; set; }
        public decimal ShiftC { get; set; }

        public decimal TotalProduction { get; set; } // Calculated

        public string? Remarks { get; set; }
        public bool IsManualEntry { get; set; }
    }
}
