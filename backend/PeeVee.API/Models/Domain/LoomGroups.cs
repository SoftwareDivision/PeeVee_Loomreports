using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class LoomGroups
    {
        [Key]
        public int GroupId { get; set; }

        [Required]
        public string GroupName { get; set; }

        [Required]
        public string LoomRanges { get; set; }

        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }
    }
}
