namespace PeeVee.API.DTOs
{
    public class DashboardStatsDto
    {
        public double TodayProduction { get; set; }
        public double TodayEfficiency { get; set; }
        public int ActiveLooms { get; set; }
        public double TotalDetention { get; set; }
        public List<ShiftPerformanceDto> ShiftPerformance { get; set; } = new();
        public List<TrendDataDto> ProductionTrend { get; set; } = new();
        public List<MajorDetentionDto> MajorDetentions { get; set; } = new();
    }

    public class ShiftPerformanceDto
    {
        public string Shift { get; set; } = string.Empty;
        public double TodayProduction { get; set; }
        public double TodayEfficiency { get; set; }
        public double MtdProduction { get; set; }
        public double MtdEfficiency { get; set; }
        public string Trend { get; set; } = "stable";
    }

    public class TrendDataDto
    {
        public string Date { get; set; } = string.Empty;
        public double Production { get; set; }
        public double Efficiency { get; set; }
    }

    public class MajorDetentionDto
    {
        public string Type { get; set; } = string.Empty;
        public double Today { get; set; }
        public double UpToDate { get; set; }
        public int AffectedLooms { get; set; }
    }
}
