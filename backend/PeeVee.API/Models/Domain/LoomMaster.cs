using System.ComponentModel.DataAnnotations;

namespace PeeVee.API.Models.Domain
{
    public class LoomMaster
    {
        [Key]
        public int LoomId { get; set; }

        public string? NoOfFrames { get; set; }

        [Required]
        public required string LoomNo { get; set; }

        public string? Ags { get; set; }
        public string? LoomType { get; set; }
        public string? LoomWidth { get; set; }
        public string? WvgShed { get; set; }
    }
}
