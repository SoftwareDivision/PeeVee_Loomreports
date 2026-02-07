using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models
{
    public class LoomMaster
    {
        [Key]
        public int LoomId { get; set; }

        [Required]
        public int LoomNo { get; set; }
        
        public string? WvgShed { get; set; } // Renamed from Section to match "Wvg Shed"
        
        public string? LoomType { get; set; } // Renamed from Description to match "Loom Type"
        
        public string? LoomWidth { get; set; } // Renamed from SpecialFeature to match "Loom Width"
        
        public string? NoOfFrames { get; set; } // Renamed from Frame to match "No. of Shaft" / "Frames"
        
        public string? Ags { get; set; } // Renamed from LycraAttachment to match "Ags"
    }
}
