using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class ShiftMaster
    {
        [Key]
        public int ShiftId { get; set; }

        [Required]
        public required string ShiftName { get; set; }

        public TimeSpan? StartTime { get; set; }
        public string? StartUnit { get; set; }

        public TimeSpan? EndTime { get; set; }
        public string? EndUnit { get; set; }
    }
}
