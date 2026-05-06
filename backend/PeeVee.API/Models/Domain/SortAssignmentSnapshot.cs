using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models.Domain
{
    public class SortAssignmentSnapshot
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public DateOnly ProductionDate { get; set; }

        [Required]
        public string ShiftName { get; set; } = "";

        [Required]
        public string LoomNo { get; set; } = "";

        public string? SortNo { get; set; }

        // Copy from SortMaster
        public string? WarpCount1 { get; set; }
        public string? WarpYarnType1 { get; set; }
        public string? WarpMaterial1 { get; set; }
        public string? WarpBlendPer1 { get; set; }
        
        public string? WarpCount2 { get; set; }
        public string? WarpYarnType2 { get; set; }
        public string? WarpMaterial2 { get; set; }
        public string? WarpBlendPer2 { get; set; }

        public string? WeftCount1 { get; set; }
        public string? WeftYarnType1 { get; set; }
        public string? WeftMaterial1 { get; set; }
        public string? WeftBlendPer1 { get; set; }

        public string? WeftCount2 { get; set; }
        public string? WeftYarnType2 { get; set; }
        public string? WeftMaterial2 { get; set; }
        public string? WeftBlendPer2 { get; set; }
        
        public string? WeftCount3 { get; set; }
        public string? WeftYarnType3 { get; set; }
        public string? WeftMaterial3 { get; set; }
        public string? WeftBlendPer3 { get; set; }

        public decimal? EndsInch1 { get; set; }
        public decimal? EndsInch2 { get; set; }
        
        public string? ReedCount { get; set; }
        public string? NoOfEndsDent { get; set; }
        
        public decimal? PicksInch1 { get; set; }
        public decimal? PicksInch2 { get; set; }
        public decimal? PicksInch3 { get; set; }

        public string? ReedSpace { get; set; }
        public string? Weave { get; set; }
        public string? Direction { get; set; }
        
        public decimal? UnsizedGlm { get; set; }
        public decimal? UnsizedGsm { get; set; }
        
        public string? HsnCode { get; set; }
        public string? Remarks { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
