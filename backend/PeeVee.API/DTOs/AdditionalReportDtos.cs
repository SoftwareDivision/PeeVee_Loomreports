namespace PeeVee.API.DTOs
{
    // ─────────────────────────────────────────────
    //  Reed Space Reports
    // ─────────────────────────────────────────────
    public class ReedSpaceReportDto
    {
        public List<ReedSpaceLoomDto> Looms190cm { get; set; } = new();
        public List<ReedSpaceLoomDto> Looms210cm { get; set; } = new();
        public List<ReedSpaceLoomDto> AllLooms { get; set; } = new();
        public List<ReedSpaceLoomDto> Below74 { get; set; } = new();
        public List<ReedSpaceRangeDto> Ranges { get; set; } = new();
    }

    public class ReedSpaceLoomDto
    {
        public int Id { get; set; }
        public int LoomNo { get; set; }
        public string SortNo { get; set; } = "";
        public double ReedSpace { get; set; }
        public double WidthInch { get; set; }
        public string Status { get; set; } = "Running";
    }

    public class ReedSpaceRangeDto
    {
        public string Range { get; set; } = "";
        public int LoomCount { get; set; }
        public double AvgReedSpace { get; set; }
    }

    // ─────────────────────────────────────────────
    //  Summary Reports
    // ─────────────────────────────────────────────
    public class SummaryReportDto
    {
        public List<ShedRpmDto> Rpm { get; set; } = new();
        public List<ShedProductionSummaryDto> Production { get; set; } = new();
        public List<ShedEpiPpiDto> EpiPpi { get; set; } = new();
        public List<ShedEfficiencyDto> Efficiency { get; set; } = new();
        public List<ShedKtgGtgDto> KtgGtg { get; set; } = new();
        public List<OverallMetricDto> Overall { get; set; } = new();
    }

    public class ShedRpmDto
    {
        public string Shed { get; set; } = "";
        public double AvgRPM { get; set; }
        public double TargetRPM { get; set; }
        public double Variance { get; set; }
        public int LoomCount { get; set; }
    }

    public class ShedProductionSummaryDto
    {
        public string Shed { get; set; } = "";
        public double Today { get; set; }
        public double Mtd { get; set; }
        public double Ytd { get; set; }
        public double AvgDaily { get; set; }
    }

    public class ShedEpiPpiDto
    {
        public string Shed { get; set; } = "";
        public double AvgEPI { get; set; }
        public double AvgPPI { get; set; }
        public double AvgReedCount { get; set; }
    }

    public class ShedEfficiencyDto
    {
        public string Shed { get; set; } = "";
        public double Today { get; set; }
        public double Mtd { get; set; }
        public double Target { get; set; }
        public string Trend { get; set; } = "stable";
    }

    public class ShedKtgGtgDto
    {
        public string Shed { get; set; } = "";
        public double Knotting { get; set; }
        public double Gaitting { get; set; }
        public int ReedChange { get; set; }
        public double TotalHours { get; set; }
    }

    public class OverallMetricDto
    {
        public string Metric { get; set; } = "";
        public double Value { get; set; }
        public string Unit { get; set; } = "";
    }

    // ─────────────────────────────────────────────
    //  Count & Loom Detail Reports
    // ─────────────────────────────────────────────
    public class CountLoomReportDto
    {
        public List<CountLoomDetailDto> Data { get; set; } = new();
        public int TotalLooms { get; set; }
    }

    public class CountLoomDetailDto
    {
        public int Id { get; set; }
        public int LoomNo { get; set; }
        public string SortNo { get; set; } = "";
        public string GroupKey { get; set; } = "";
        public string Description { get; set; } = "";
        public double Value1 { get; set; }
        public string Value1Label { get; set; } = "";
        public double Value2 { get; set; }
        public string Value2Label { get; set; } = "";
        public string Extra { get; set; } = "";
    }

    // ─────────────────────────────────────────────
    //  Sort RPM Report
    // ─────────────────────────────────────────────
    public class SortRPMReportDto
    {
        public List<SortRPMDto> Sorts { get; set; } = new();
    }

    public class SortRPMDto
    {
        public string SortNo { get; set; } = "";
        public string Description { get; set; } = "";
        public double Pick { get; set; }
        public double TargetRPM { get; set; }
        public double ActualRPM { get; set; }
        public double Variance { get; set; }
        public int LoomCount { get; set; }
        public double TotalMeters { get; set; }
        public double Efficiency { get; set; }
    }

    // ─────────────────────────────────────────────
    //  Shift Wise Production Report
    // ─────────────────────────────────────────────
    public class ShiftWiseReportDto
    {
        public List<ShiftWiseItemDto> Shifts { get; set; } = new();
    }

    public class ShiftWiseItemDto
    {
        public string Shift { get; set; } = "";
        public double TodayProduction { get; set; }
        public double UptoDateProduction { get; set; }
        public double TodayEfficiency { get; set; }
        public double UptoDateEfficiency { get; set; }
    }

    // ─────────────────────────────────────────────
    //  Dashboard Stats
    // ─────────────────────────────────────────────
    public class DashboardStatsDto
    {
        public double TotalProduction { get; set; }
        public double AverageEfficiency { get; set; }
        public int ActiveLooms { get; set; }
        public int TotalLooms { get; set; }
        public double DetentionHours { get; set; }
        public ComparisonDto ComparedToYesterday { get; set; } = new();
        public List<ShiftPerformanceDto> ShiftPerformance { get; set; } = new();
        public List<TrendDataDto> ProductionTrend { get; set; } = new();
        public List<MajorDetentionDto> MajorDetentions { get; set; } = new();
    }

    public class ComparisonDto
    {
        public double Production { get; set; }
        public double Efficiency { get; set; }
    }

    public class ShiftPerformanceDto
    {
        public string Shift { get; set; } = "";
        public double TodayProduction { get; set; }
        public double TodayEfficiency { get; set; }
        public double MtdProduction { get; set; }
        public double MtdEfficiency { get; set; }
        public string Trend { get; set; } = "stable";
    }

    public class TrendDataDto
    {
        public string Date { get; set; } = "";
        public double Production { get; set; }
        public double Efficiency { get; set; }
    }

    public class MajorDetentionDto
    {
        public string Type { get; set; } = "";
        public double Today { get; set; }
        public double UpToDate { get; set; }
        public int AffectedLooms { get; set; }
    }

    // ─────────────────────────────────────────────
    //  Monthly Loom Report (from Production)
    // ─────────────────────────────────────────────
    public class MonthlyLoomReportDto
    {
        public List<MonthlyLoomItemDto> Looms { get; set; } = new();
    }

    public class MonthlyLoomItemDto
    {
        public int LoomNo { get; set; }
        public List<DailyProductionSummary> DailyProduction { get; set; } = new();
        public double TotalProduction { get; set; }
        public double AverageEfficiency { get; set; }
        public bool IsHighest { get; set; }
        public bool IsLowest { get; set; }
    }

    public class DailyProductionSummary
    {
        public string Date { get; set; } = "";
        public double Production { get; set; }
        public double Efficiency { get; set; }
    }
}
