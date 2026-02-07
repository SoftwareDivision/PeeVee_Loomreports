using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models
{
    public class ShiftMaster
    {
        [Key]
        public int ShiftId { get; set; }

        [Required]
        public string ShiftName { get; set; } = string.Empty;

        public TimeSpan? StartTime { get; set; }
        public TimeSpan? EndTime { get; set; }
        
        public double? TotalHours { get; set; }
        public double? BreakDurationMinutes { get; set; }
    }
}
