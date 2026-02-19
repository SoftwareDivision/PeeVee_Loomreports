using System;
using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models
{
    public class MachineProductionData
    {
        [Key]
        public int Id { get; set; }
        public DateTime Date { get; set; }
        public string MachineName { get; set; } = string.Empty;
        public decimal ShiftA { get; set; }
        public decimal ShiftB { get; set; }
        public decimal ShiftC { get; set; }
        public bool IsManualEntry { get; set; }
    }
}
