namespace PeeVee.API.DTOs
{
    // ── Group-wise Report ──
    public class GroupWiseReportDto
    {
        public List<GroupProductionDto> Groups { get; set; } = new();
        public List<ShiftSummaryDto> ShiftSummary { get; set; } = new();
        public PlantAvgDto PlantAvg { get; set; } = new();
        public List<DetentionSummaryMetricDto> MajorDetentions { get; set; } = new();
        public List<GroupWiseComparisonDto> DailyComparison { get; set; } = new();
        public List<SortLoomMetricDto> SortLoomDetails { get; set; } = new();

        // Additional Info
        public string Remarks { get; set; } = string.Empty;
        public decimal PlantUnitToday { get; set; }
        public decimal PlantUnitUpToDate { get; set; }
        public string IsoNumber { get; set; } = string.Empty;
    }

    public class SortLoomMetricDto
    {
        public string SortName { get; set; } = string.Empty;
        public string LoomNo { get; set; } = string.Empty;
        public string LoomType { get; set; } = string.Empty;
        public decimal RPM { get; set; }
        public decimal Meter { get; set; }
        public decimal Efficiency { get; set; }
    }

    public class MetricPairDto
    {
        public decimal Today { get; set; }
        public decimal UpToDate { get; set; }
    }

    public class GroupProductionDto
    {
        public int GroupId { get; set; }
        public string GroupName { get; set; } = string.Empty;
        public string LoomRanges { get; set; } = string.Empty;
        
        // Per Shift Metrics (mostly today's but let's see if we need MTD here too)
        // For the main Grid, we show Today's A, B, C shifts
        public ShiftMetricsDto ShiftA { get; set; } = new();
        public ShiftMetricsDto ShiftB { get; set; } = new();
        public ShiftMetricsDto ShiftC { get; set; } = new();

        // Right side summary of each group block
        public MetricPairDto TotalMeters { get; set; } = new();
        public MetricPairDto AverageEfficiency { get; set; } = new();
        public MetricPairDto AvgEPI { get; set; } = new();
        public MetricPairDto AvgPick { get; set; } = new();
        public MetricPairDto AvgRPM { get; set; } = new();
        
        // Detailed breakdowns for this group
        public List<ShiftSummaryDto> ShiftSummary { get; set; } = new();
        public List<DetentionSummaryMetricDto> Detentions { get; set; } = new();
        public List<SortProductionItemDto> SortProduction { get; set; } = new();
        public List<LoomSortProductionDto> LoomDetails { get; set; } = new();
    }

    public class LoomSortProductionDto
    {
        public string LoomNo { get; set; } = string.Empty;
        public string VarietyPickA { get; set; } = string.Empty;
        public decimal MeterA { get; set; }
        public decimal EffA { get; set; }
        public string VarietyPickB { get; set; } = string.Empty;
        public decimal MeterB { get; set; }
        public decimal EffB { get; set; }
        public string VarietyPickC { get; set; } = string.Empty;
        public decimal MeterC { get; set; }
        public decimal EffC { get; set; }
        public decimal AvgMeter { get; set; }
        public decimal AvgEff { get; set; }
    }

    public class SortProductionItemDto
    {
        public string SortName { get; set; } = string.Empty;
        public decimal AvgSpeed { get; set; } // RPM
        public decimal TodayMeters { get; set; }
        public decimal UpToDateMeters { get; set; }
        public decimal AvgEfficiency { get; set; }
    }

    public class ShiftMetricsDto
    {
        public decimal Production { get; set; } // Mtrs
        public decimal Efficiency { get; set; } // Eff %
        public decimal LossEfficiency { get; set; } // Loss Eff
        public decimal TotalEfficiency { get; set; } // Total (Net)
        public decimal EPI { get; set; } // EPI for this shift
        public decimal Pick { get; set; } // Pick for this shift
        public decimal RPM { get; set; } // RPM for this shift
        public decimal CalculatedProduction { get; set; } // Theoretical 100%
        public int RunningLooms { get; set; } // Running looms count for this shift
    }

    public class ShiftSummaryDto
    {
        public string Shift { get; set; } = string.Empty;
        public MetricPairDto Production { get; set; } = new();
        public MetricPairDto Efficiency { get; set; } = new();
    }

    public class PlantAvgDto
    {
        public MetricPairDto AverageEfficiency { get; set; } = new();
        public MetricPairDto TotalMeters { get; set; } = new();
        public MetricPairDto AvgPick { get; set; } = new();
        public MetricPairDto AvgEPI { get; set; } = new();
        public MetricPairDto AvgRPM { get; set; } = new();
        public MetricPairDto TotalPick { get; set; } = new();
    }

    public class DetentionSummaryMetricDto
    {
        public string Reason { get; set; } = string.Empty;
        public string Today { get; set; } = "00:00"; // Assuming time format from image
        public string UpToDate { get; set; } = "00:00";
        public bool ExcludeFromTotal { get; set; }
    }
    
    public class GroupWiseComparisonDto
    {
        public string Date { get; set; } = "";
        public decimal TotalProduction { get; set; }
        public decimal AvgEfficiency { get; set; }
        public decimal AvgRPM { get; set; }
        public decimal AvgPick { get; set; }
        public decimal AvgEPI { get; set; }
        public decimal TotalPick { get; set; }
        public decimal ShiftAProd { get; set; }
        public decimal ShiftBProd { get; set; }
        public decimal ShiftCProd { get; set; }
        public decimal ShiftAEff { get; set; }
        public decimal ShiftBEff { get; set; }
        public decimal ShiftCEff { get; set; }
    }

    // ── E-Shed & Jacquard Report ──
    public class EShedJacquardReportDto
    {
        public List<ShedProductionDto> Sheds { get; set; } = new();
    }

    public class ShedProductionDto
    {
        public int Id { get; set; }
        public string Shed { get; set; } = string.Empty;
        public int LoomCount { get; set; }
        public decimal Production { get; set; }
        public decimal Efficiency { get; set; }
        public decimal AvgRPM { get; set; }
    }

    // ── Knotting & Gaitting Report ──
    public class KnottingGaittingReportDto
    {
        public List<KnottingGaittingEntryDto> Entries { get; set; } = new();
    }

    public class KnottingGaittingEntryDto
    {
        public string Id { get; set; } = string.Empty;
        public required string LoomNo { get; set; }
        public string Date { get; set; } = string.Empty;
        public string Shift { get; set; } = string.Empty;
        public string ActivityType { get; set; } = string.Empty;  // "Knotting" or "Gaitting"
        public decimal TimeHours { get; set; }
        public string Remarks { get; set; } = string.Empty;
    }

    // ── Machine-wise Production Report ──
    public class MachineWiseReportDto
    {
        public List<MachineProductionDto> Machines { get; set; } = new();
    }

    public class MachineProductionDto
    {
        public string Id { get; set; } = string.Empty;
        public string MachineName { get; set; } = string.Empty;
        public decimal ShiftA { get; set; }
        public decimal ShiftB { get; set; }
        public decimal ShiftC { get; set; }
        public decimal Total { get; set; }
        public decimal ShiftA_Eff { get; set; }
        public decimal ShiftB_Eff { get; set; }
        public decimal ShiftC_Eff { get; set; }
        public decimal AvgEfficiency { get; set; }
        public bool IsManualEntry { get; set; }
    }

    // ── Detention Report ──
    public class DetentionReportDto
    {
        public List<DetentionSummaryDto> Detentions { get; set; } = new();
    }

    public class DetentionSummaryDto
    {
        public required string LoomNo { get; set; }
        public double StopMinutes { get; set; }
        public double RunMinutes { get; set; }
        public double TotalMinutes { get; set; }
        public double DetentionPercent { get; set; }
        public string TopReason { get; set; } = string.Empty;
    }

    // ── Sort Production Report ──
    public class SortProductionReportDto
    {
        public List<SortProductionDto> Sorts { get; set; } = new();
    }

    public class SortProductionDto
    {
        public string SortNo { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public decimal TotalMeters { get; set; }
        public int LoomCount { get; set; }
        public decimal AverageEfficiency { get; set; }
        public decimal Pick { get; set; }
    }

    //── Sort Wise Production Report──
    public class SortWiseProductionReportDto
    {
        public List<SortWiseProductionItemDto> Data { get; set; } = new();
        public decimal TotalTodayMeters { get; set; }
        public decimal TotalUpToDateMeters { get; set; }
        public int TotalLoomCount { get; set; }
        public int RunningSortCount { get; set; }
        public int StoppedSortCount { get; set; }
        public int TotalSortCount { get; set; }
        public decimal AvgSpeed { get; set; }
        public decimal AvgEfficiency { get; set; }
        public List<SortWiseComparisonDto> GroupWiseComparison { get; set; } = new();
        public List<SortWiseComparisonDto> ShedWiseComparison { get; set; } = new();
        public string? Message { get; set; }
    }

    public class SortWiseProductionItemDto
    {
        public string SortName { get; set; } = string.Empty;
        public decimal AvgSpeed { get; set; } // RPM
        public decimal TodayMeters { get; set; }
        public decimal UpToDateMeters { get; set; }
        public decimal AvgMeter { get; set; }
        public decimal AvgEfficiency { get; set; }
        public int LoomCount { get; set; }
    }

    public class SortWiseComparisonDto
    {
        public string Name { get; set; } = string.Empty;
        public int SortCount { get; set; }
        public int LoomCount { get; set; }
        public decimal TotalMeters { get; set; }
        public decimal UpToDateMeters { get; set; }
        public decimal AvgEfficiency { get; set; }
    }

    //── Shift-wise RPM Report──
    public class ShiftWiseRPMReportDto
    {
        public List<ShiftWiseRPMItemDto> Data { get; set; } = new();
        public decimal TotalAverageMeter { get; set; }
        public decimal TotalAverageEfficiency { get; set; }

        // Shift-level RPM totals for summary
        public decimal ShiftARPM { get; set; }
        public decimal ShiftBRPM { get; set; }
        public decimal ShiftCRPM { get; set; }
    }

    public class ShiftWiseRPMItemDto
    {
        public string LoomNo { get; set; } = string.Empty;
        public string VarietyPick { get; set; } = string.Empty;
        
        // Shift-wise Variety/Pick
        public string VarietyPickA { get; set; } = string.Empty;
        public string VarietyPickB { get; set; } = string.Empty;
        public string VarietyPickC { get; set; } = string.Empty;
        
        // Shift-wise Meter columns
        public decimal ShiftAMeter { get; set; }
        public decimal ShiftBMeter { get; set; }
        public decimal ShiftCMeter { get; set; }
        
        // Shift-wise Efficiency columns
        public decimal ShiftAEff { get; set; }
        public decimal ShiftBEff { get; set; }
        public decimal ShiftCEff { get; set; }
        
        // Average columns
        public decimal AverageMeter { get; set; }
        public decimal AverageEfficiency { get; set; }
    }
}
