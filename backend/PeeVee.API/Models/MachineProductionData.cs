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
        public double ShiftA { get; set; }
        public double ShiftB { get; set; }
        public double ShiftC { get; set; }
        public bool IsManualEntry { get; set; }
    }
}
