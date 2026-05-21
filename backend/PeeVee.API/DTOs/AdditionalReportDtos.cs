namespace PeeVee.API.DTOs
{
    // ─────────────────────────────────────────────
    //  Reed Space Reports
    // ─────────────────────────────────────────────
    public class ReedSpaceReportDto
    {
        public List<ReedSpaceSummaryDto> Summary190cm { get; set; } = new();
        public List<ReedSpaceSummaryDto> Summary210cm { get; set; } = new();
        public List<ReedSpaceSummaryDto> SummaryOverall { get; set; } = new();
        public List<ReedSpaceSummaryDto> SummaryBelow74 { get; set; } = new();
        public List<ReedSpaceRangeDto> Ranges { get; set; } = new();
        public List<LoomGroupReedSpaceDto> GroupDistribution { get; set; } = new();
        
        public decimal GrandAvgReedSpace { get; set; }
        public decimal GrandAvgWidth { get; set; }
        public int TotalLoomCount { get; set; }
        public int TotalRunningLooms { get; set; }
        public decimal TotalProduction { get; set; }
        public decimal OverallEfficiency { get; set; }

        // Legacy/Table Data (kept for drill-down if needed, but primary focus is Summaries)
        public List<ReedSpaceLoomDto> AllLooms { get; set; } = new(); 
        public string? Message { get; set; }
    }

    public class ReedSpaceSummaryDto
    {
        public decimal ReedSpace { get; set; }
        public string LoomWidth { get; set; } = ""; // Mapped machine width(s)
        public string LoomNos { get; set; } = ""; // Compact list like "L101, L102"
        public string RunningLoomNos { get; set; } = ""; // Only running ones
        public int Count { get; set; }
        public int RunningCount { get; set; }
        public decimal TotalProduction { get; set; }
        public decimal AverageEfficiency { get; set; }
    }

    public class LoomGroupReedSpaceDto
    {
        public string GroupName { get; set; } = "";
        public List<ReedSpaceSummaryDto> Distribution { get; set; } = new();
        public int TotalLooms { get; set; }
        public int TotalRunning { get; set; }
        public decimal AvgReedSpace { get; set; }
        public decimal TotalProduction { get; set; }
        public decimal AvgEfficiency { get; set; }
    }

    public class ReedSpaceLoomDto
    {
        public int Id { get; set; }
        public required string LoomNo { get; set; }
        public string SortNo { get; set; } = "";
        public decimal ReedSpace { get; set; }
        public decimal WidthInch { get; set; }
        public string Status { get; set; } = "Running";
    }

    public class ReedSpaceRangeDto
    {
        public string Range { get; set; } = "";
        public string LoomWidth { get; set; } = ""; // Mapped machine width(s) in this range
        public string LoomNos { get; set; } = "";
        public int LoomCount { get; set; }
        public int RunningCount { get; set; }
        public decimal AvgReedSpace { get; set; }
    }

    // ─────────────────────────────────────────────
    //  Summary Reports
    // ─────────────────────────────────────────────
    public class SummaryReportDto
    {
        public List<string> AvailableSheds { get; set; } = new();
        public List<ShedRpmDto> Rpm { get; set; } = new();
        public List<ShedProductionSummaryDto> Production { get; set; } = new();
        public List<ShedEpiPpiDto> EpiPpi { get; set; } = new();
        public List<ShedEfficiencyDto> Efficiency { get; set; } = new();
        public List<ShedKtgGtgDto> KtgGtg { get; set; } = new();
        public List<OverallMetricDto> Overall { get; set; } = new();

        // New for Graphs
        public List<DailyProductionTrendDto> Last7DaysTrend { get; set; } = new();
        public ComparisonDataDto TwoDayComparison { get; set; } = new();
        public List<ShiftProductionDto> ShiftWiseData { get; set; } = new();
        public List<LoomComparisonDto> LoomComparison { get; set; } = new();
        public List<GroupWiseComparisonDto> DailyComparison { get; set; } = new();
        public List<ProductionVarianceReasonDto> VarianceReasons { get; set; } = new();
        public List<ProductionVarianceReasonDto> VarianceReasons7Days { get; set; } = new();
    }

    public class ProductionVarianceReasonDto
    {
        public string LoomNo { get; set; } = "";
        public string Type { get; set; } = ""; // Drop, Increase, Stop, Start, RpmDrop, RpmIncrease
        public decimal YesterdayValue { get; set; }
        public decimal TodayValue { get; set; }
        public decimal Change { get; set; }
        public string Description { get; set; } = "";
        public List<string> Factors { get; set; } = new();

        // Mathematical attribution: meters lost/gained by each physical factor
        public decimal? DowntimeLossMeters { get; set; }
        public decimal? SpeedLossMeters { get; set; }
        public decimal? EfficiencyLossMeters { get; set; }
        public decimal? DensityLossMeters { get; set; }

        // Per-category detention breakdown from DetentionData table
        public List<DetentionCategoryDto> DetentionBreakdown { get; set; } = new();

        // Knotting & Gaitting activity from KnottingGaittingData table
        public decimal? KnottingHours { get; set; }
        public decimal? GaittingHours { get; set; }
        public string? KnottingRemarks { get; set; }
        public string? GaittingRemarks { get; set; }

        // Daily trend data for graphical sparklines/charts
        public List<DailyProductionTrendDto> DailyTrend { get; set; } = new();
    }

    public class DetentionCategoryDto
    {
        public string Category { get; set; } = "";  // "Beam Knotting", "Beam Gaitting", "Reed Change", "Electrical", "Maintenance", "Other"
        public decimal Minutes { get; set; }
        public string? Remarks { get; set; }
    }

    public class DailyProductionTrendDto
    {
        public string Date { get; set; } = "";
        public decimal Production { get; set; }
        public decimal Efficiency { get; set; }
    }

    public class ComparisonDataDto
    {
        public string Day1Label { get; set; } = "";
        public decimal Day1Production { get; set; }
        public decimal Day1Efficiency { get; set; }
        public string Day2Label { get; set; } = "";
        public decimal Day2Production { get; set; }
        public decimal Day2Efficiency { get; set; }
    }

    public class ShiftProductionDto
    {
        public string Shift { get; set; } = "";
        public decimal Production { get; set; }
        public decimal Efficiency { get; set; }
    }

    public class LoomComparisonDto
    {
        public string LoomNo { get; set; } = "";
        public string Date { get; set; } = ""; // Added for daily breakdown
        public decimal AvgPick { get; set; }
        public decimal AvgEPI { get; set; }
        public decimal AvgRPM { get; set; }
        public decimal TotalPick { get; set; }
        public decimal TotalProduction { get; set; }
        public decimal AvgEfficiency { get; set; }
    }

    public class ShedRpmDto
    {
        public string Shed { get; set; } = "";
        public decimal AvgRPM { get; set; }
        public decimal TargetRPM { get; set; }
        public decimal Variance { get; set; }
        public int LoomCount { get; set; }
    }

    public class ShedProductionSummaryDto
    {
        public string Shed { get; set; } = "";
        public decimal Today { get; set; }
        public decimal Mtd { get; set; }
        public decimal Ytd { get; set; }
        public decimal AvgDaily { get; set; }
    }

    public class ShedEpiPpiDto
    {
        public string Shed { get; set; } = "";
        public decimal AvgEPI { get; set; }
        public decimal AvgPPI { get; set; }
        public decimal AvgReedCount { get; set; }
    }

    public class ShedEfficiencyDto
    {
        public string Shed { get; set; } = "";
        public decimal Today { get; set; }
        public decimal Mtd { get; set; }
        public decimal Target { get; set; }
        public string Trend { get; set; } = "stable";
    }

    public class ShedKtgGtgDto
    {
        public string Shed { get; set; } = "";
        public decimal Knotting { get; set; }
        public decimal Gaitting { get; set; }
        public int ReedChange { get; set; }
        public decimal TotalHours { get; set; }
        public int KnottingCount { get; set; }
        public int GaittingCount { get; set; }
    }

    public class OverallMetricDto
    {
        public string Metric { get; set; } = "";
        public decimal Value { get; set; }
        public string Unit { get; set; } = "";
    }

    // ─────────────────────────────────────────────
    //  Count & Loom Detail Reports
    // ─────────────────────────────────────────────
    public class CountLoomReportDto
    {
        public List<CountLoomDetailDto> Data { get; set; } = new();
        public int TotalLooms { get; set; }
        public string? Message { get; set; }
    }

    public class CountLoomDetailDto
    {
        public int Id { get; set; }
        public string LoomNo { get; set; } = "";
        public string SortNo { get; set; } = "";
        public string GroupKey { get; set; } = "";
        public string Description { get; set; } = "";
        
        [System.Text.Json.Serialization.JsonPropertyName("value1")]
        public string Value1 { get; set; } = "";
        public string Value1Label { get; set; } = "";
        
        [System.Text.Json.Serialization.JsonPropertyName("value2")]
        public string Value2 { get; set; } = "";
        public string Value2Label { get; set; } = "";
        
        [System.Text.Json.Serialization.JsonPropertyName("value3")]
        public string Value3 { get; set; } = "";
        public string Value3Label { get; set; } = "";
        
        public string Extra { get; set; } = "";
        
        [System.Text.Json.Serialization.JsonPropertyName("WeftMaterial")]
        public string WeftMaterial { get; set; } = "";
        
        [System.Text.Json.Serialization.JsonPropertyName("WeftYarnType")]
        public string WeftYarnType { get; set; } = "";
        
        [System.Text.Json.Serialization.JsonPropertyName("WeftBlend")]
        public string WeftBlend { get; set; } = "";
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
        public decimal Pick { get; set; }
        public decimal TargetRPM { get; set; }
        public decimal ActualRPM { get; set; }
        public decimal Variance { get; set; }
        public int LoomCount { get; set; }
        public decimal TotalMeters { get; set; }
        public decimal Efficiency { get; set; }
    }

    // ─────────────────────────────────────────────
    //  Shift Wise Production Report
    // ─────────────────────────────────────────────
    public class ShiftWiseReportDto
    {
        public List<ShiftWiseItemDto> Shifts { get; set; } = new();
        public decimal OverallTodayEff { get; set; }
        public decimal OverallUptoDateEff { get; set; }
    }

    public class ShiftWiseItemDto
    {
        public string Shift { get; set; } = "";
        public decimal TodayProduction { get; set; }
        public decimal UptoDateProduction { get; set; }
        public decimal TodayEfficiency { get; set; }
        public decimal UptoDateEfficiency { get; set; }
        public decimal TodayLossEfficiency { get; set; }
        public decimal TodayTotalEfficiency { get; set; }
        public decimal UptoDateLossEfficiency { get; set; }
        public decimal UptoDateTotalEfficiency { get; set; }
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
        public required string LoomNo { get; set; }
        public List<DailyProductionSummary> DailyProduction { get; set; } = new();
        public decimal TotalProduction { get; set; }
        public decimal AverageEfficiency { get; set; }
        public bool IsHighest { get; set; }
        public bool IsLowest { get; set; }
    }

    public class DailyProductionSummary
    {
        public string Date { get; set; } = "";
        public decimal Production { get; set; }
        public decimal Efficiency { get; set; }
    }

    // ─────────────────────────────────────────────
    //  Hard Waste Reports
    // ─────────────────────────────────────────────
    public class HardWasteReportDto
    {
        public List<HardWasteDailyRowDto> DailyData { get; set; } = new();
        public List<HardWasteCategorySummaryDto> CategorySummaries { get; set; } = new();
        public List<HardWasteUnitSummaryDto> UnitSummaries { get; set; } = new();
        public decimal GrandTotal { get; set; }
        public decimal MtdTotal { get; set; }
        public decimal AvgDaily { get; set; }
        public string? Message { get; set; }
    }

    public class HardWasteDailyRowDto
    {
        public string Date { get; set; } = "";
        public Dictionary<string, decimal> UnitWeights { get; set; } = new();
        public decimal LoomTotal { get; set; }
        public decimal LeasingTotal { get; set; }
        public decimal DrawingTotal { get; set; }
        public decimal LDTotal { get; set; }
        public decimal GrandTotal { get; set; }
        public decimal PlasticWaste { get; set; }
    }

    public class HardWasteCategorySummaryDto
    {
        public string Category { get; set; } = "";
        public decimal TotalWeight { get; set; }
        public decimal Percentage { get; set; }
    }

    public class HardWasteUnitSummaryDto
    {
        public string UnitName { get; set; } = "";
        public string Category { get; set; } = "";
        public decimal TotalWeight { get; set; }
        public decimal MtdWeight { get; set; }
    }
}
