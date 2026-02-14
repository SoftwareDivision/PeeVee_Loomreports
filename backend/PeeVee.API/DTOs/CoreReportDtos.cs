namespace PeeVee.API.DTOs
{
    // ── Group-wise Report ──
    public class GroupWiseReportDto
    {
        public List<GroupProductionDto> Groups { get; set; } = new();
        public List<ShiftSummaryDto> ShiftSummary { get; set; } = new();
        public PlantAvgDto PlantAvg { get; set; } = new();
        public List<DetentionSummaryMetricDto> MajorDetentions { get; set; } = new();
    }

    public class MetricPairDto
    {
        public double Today { get; set; }
        public double UpToDate { get; set; }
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
    }

    public class ShiftMetricsDto
    {
        public double Production { get; set; } // Mtrs
        public double Efficiency { get; set; } // Eff %
        public double LossEfficiency { get; set; } // Loss Eff
        public double TotalEfficiency { get; set; } // Total (Net)
    }

    public class ShiftSummaryDto
    {
        public string Shift { get; set; } = string.Empty;
        public MetricPairDto Production { get; set; } = new();
        public MetricPairDto Efficiency { get; set; } = new();
    }

    public class PlantAvgDto
    {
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
        public double Production { get; set; }
        public double Efficiency { get; set; }
        public double AvgRPM { get; set; }
    }

    // ── Knotting & Gaitting Report ──
    public class KnottingGaittingReportDto
    {
        public List<KnottingGaittingEntryDto> Entries { get; set; } = new();
    }

    public class KnottingGaittingEntryDto
    {
        public string Id { get; set; } = string.Empty;
        public int LoomNo { get; set; }
        public string Date { get; set; } = string.Empty;
        public string Shift { get; set; } = string.Empty;
        public string ActivityType { get; set; } = string.Empty;  // "Knotting" or "Gaitting"
        public double TimeHours { get; set; }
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
        public double ShiftA { get; set; }
        public double ShiftB { get; set; }
        public double ShiftC { get; set; }
        public double Total { get; set; }
        public double ShiftA_Eff { get; set; }
        public double ShiftB_Eff { get; set; }
        public double ShiftC_Eff { get; set; }
        public double AvgEfficiency { get; set; }
        public bool IsManualEntry { get; set; }
    }

    // ── Detention Report ──
    public class DetentionReportDto
    {
        public List<DetentionSummaryDto> Detentions { get; set; } = new();
    }

    public class DetentionSummaryDto
    {
        public int LoomNo { get; set; }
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
        public double TotalMeters { get; set; }
        public int LoomCount { get; set; }
        public double AverageEfficiency { get; set; }
        public double Pick { get; set; }
    }
}
