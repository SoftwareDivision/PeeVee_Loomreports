using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace PeeVee.API.Models.Domain
{
    public class TestingGroupWiseReport
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public DateOnly ReportDate { get; set; }

        [Required]
        public string Shift { get; set; } = string.Empty;

        [Required]
        public string GroupName { get; set; } = string.Empty;

        public string? LoomNo { get; set; }

        public string? SortNo { get; set; }

        public int TotalLooms { get; set; }
        public int RunningLooms { get; set; }
        
        [Column(TypeName = "decimal(18, 2)")]
        public decimal AvgRPM { get; set; }

        [Column(TypeName = "decimal(18, 2)")]
        public decimal ActualProduction { get; set; }

        [Column(TypeName = "decimal(18, 2)")]
        public decimal AvgEPI { get; set; }

        [Column(TypeName = "decimal(18, 2)")]
        public decimal AvgPPI { get; set; }

        [Column(TypeName = "decimal(18, 2)")]
        public decimal CalculatedProduction { get; set; }

        [Column(TypeName = "decimal(18, 2)")]
        public decimal Efficiency { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
