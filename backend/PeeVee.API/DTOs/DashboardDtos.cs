namespace PeeVee.API.DTOs
{
    public class DashboardStatsDto
    {
        public decimal TodayProduction { get; set; }
        public decimal TodayEfficiency { get; set; }
        public int ActiveLooms { get; set; }
        public decimal TotalDetention { get; set; }

        // New KPI fields
        public decimal AvgEPI { get; set; }
        public decimal AvgPPI { get; set; }
        public decimal AvgRPM { get; set; }
        public int NoOfSorts { get; set; }
        public int NoOfWefts { get; set; }
        public decimal AvgReedSpace { get; set; }

        public List<ShiftPerformanceDto> ShiftPerformance { get; set; } = new();
        public List<TrendDataDto> ProductionTrend { get; set; } = new();
        public List<MajorDetentionDto> MajorDetentions { get; set; } = new();

        // New summary tables
        public List<DateWiseSummaryDto> DateWiseSummary { get; set; } = new();
        public List<MonthWiseSummaryDto> MonthWiseSummary { get; set; } = new();
    }

    public class ShiftPerformanceDto
    {
        public string Shift { get; set; } = string.Empty;
        public decimal TodayProduction { get; set; }
        public decimal TodayEfficiency { get; set; }
        public decimal MtdProduction { get; set; }
        public decimal MtdEfficiency { get; set; }
        public string Trend { get; set; } = "stable";
    }

    public class TrendDataDto
    {
        public string Date { get; set; } = string.Empty;
        public decimal Production { get; set; }
        public decimal Efficiency { get; set; }
    }

    public class MajorDetentionDto
    {
        public string Type { get; set; } = string.Empty;
        public decimal Today { get; set; }
        public decimal UpToDate { get; set; }
        public int AffectedLooms { get; set; }
    }

    public class DateWiseSummaryDto
    {
        public string Date { get; set; } = string.Empty;
        public decimal Production { get; set; }
        public decimal Efficiency { get; set; }
        public int ActiveLooms { get; set; }
    }

    public class MonthWiseSummaryDto
    {
        public string Month { get; set; } = string.Empty;
        public decimal Production { get; set; }
        public decimal Efficiency { get; set; }
        public int ActiveLooms { get; set; }
    }
}
