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
        public string ShedName { get; set; }
        public int LoomCount { get; set; }
        
        // Key Metrics
        public double AverageEfficiency { get; set; }
        public double TotalProductionMeters { get; set; }
        public double AverageRPM { get; set; }
        
        // Detention Metrics
        public double TotalDetentionMinutes { get; set; }
        public DetentionBreakdownDto DetentionBreakdown { get; set; } = new DetentionBreakdownDto();
    }

    public class PlantPerformanceDto
    {
        public int TotalLooms { get; set; }
        public double OverallEfficiency { get; set; }
        public double TotalProductionAndDetention { get; set; } // Just a placeholder, maybe TotalProductionMeters?
        public double TotalProductionMeters { get; set; }
        public double TotalDetentionMinutes { get; set; }
    }

    public class DetentionBreakdownDto
    {
        public double BeamKnotting { get; set; }
        public double BeamGaitting { get; set; }
        public double Electrical { get; set; }
        public double Mechanical { get; set; }
        public double Other { get; set; }
        public double Total { get; set; }
    }
}
