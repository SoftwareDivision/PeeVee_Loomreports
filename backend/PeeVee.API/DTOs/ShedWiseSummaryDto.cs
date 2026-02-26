using System.Collections.Generic;

namespace PeeVee.API.DTOs
{
    public class ShedWiseSummaryDto
    {
        public List<ShedPerformanceDto> Sheds { get; set; } = new List<ShedPerformanceDto>();
        public PlantPerformanceDto Overall { get; set; } = new PlantPerformanceDto();
    }

    public class ShedPerformanceDto
    {
        public required string ShedName { get; set; }
        public int LoomCount { get; set; }
        
        // Key Metrics
        public decimal AverageEfficiency { get; set; }
        public decimal TotalProductionMeters { get; set; }
        public decimal AverageRPM { get; set; }
        
        // Detention Metrics
        public decimal TotalDetentionMinutes { get; set; }
        public DetentionBreakdownDto DetentionBreakdown { get; set; } = new DetentionBreakdownDto();
    }

    public class PlantPerformanceDto
    {
        public int TotalLooms { get; set; }
        public decimal OverallEfficiency { get; set; }
        public decimal TotalProductionAndDetention { get; set; } // Just a placeholder, maybe TotalProductionMeters?
        public decimal TotalProductionMeters { get; set; }
        public decimal TotalDetentionMinutes { get; set; }
    }

    public class DetentionBreakdownDto
    {
        public decimal BeamKnotting { get; set; }
        public decimal BeamGaitting { get; set; }
        public decimal Electrical { get; set; }
        public decimal Mechanical { get; set; }
        public decimal Other { get; set; }
        public decimal Total { get; set; }
    }
}
