using System;
using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models
{
    public class LoomGroup
    {
        [Key]
        public int GroupId { get; set; }
        public string GroupName { get; set; } = string.Empty;
        public string LoomRanges { get; set; } = string.Empty; // e.g., "1-54" or "515-520, 521-525" if multiple
        public DateTime CreatedAt { get; set; } = DateTime.Now;
        public DateTime UpdatedAt { get; set; } = DateTime.Now;
    }
}
