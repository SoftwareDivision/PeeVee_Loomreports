using System;
using System.Collections.Generic;

namespace PeeVee.API.DTOs
{
    public class DashboardKpiDto
    {
        public decimal? AvgGLM { get; set; }
        public decimal? AvgGSM { get; set; }
        public decimal? AvgCount { get; set; }
        public decimal? AvgEPI { get; set; }
        public decimal? AvgPPI { get; set; }
        public decimal? AvgRPM { get; set; }
        public decimal? WarpWaste { get; set; }
        public decimal? WeftWaste { get; set; }
        public int? NoOfSorts { get; set; }
        public int? NoOfWefts { get; set; }
        public decimal? AvgReedSpace { get; set; }
    }

    public class DashboardShiftSummaryDto
    {
        public string ShiftName { get; set; } = string.Empty;
        public decimal? AvgGLM { get; set; }
        public decimal? Efficiency { get; set; }
        public decimal? RPM { get; set; }
        public decimal? WarpWaste { get; set; }
        public decimal? WeftWaste { get; set; }
    }

    public class DateSummaryDto
    {
        public string Date { get; set; } = string.Empty;
        public decimal? AvgGLM { get; set; }
        public decimal? Efficiency { get; set; }
        public decimal? RPM { get; set; }
        public decimal? WarpWaste { get; set; }
        public decimal? WeftWaste { get; set; }
    }

    public class MonthSummaryDto
    {
        public string Month { get; set; } = string.Empty;
        public decimal? AvgGLM { get; set; }
        public decimal? Efficiency { get; set; }
        public decimal? RPM { get; set; }
        public decimal? WarpWaste { get; set; }
        public decimal? WeftWaste { get; set; }
    }

    public class DashboardResponseDto
    {
        public DashboardKpiDto KPIs { get; set; } = new DashboardKpiDto();
        public List<DashboardShiftSummaryDto> ShiftSummary { get; set; } = new List<DashboardShiftSummaryDto>();
        public List<DateSummaryDto> DateSummary { get; set; } = new List<DateSummaryDto>();
        public List<MonthSummaryDto> MonthSummary { get; set; } = new List<MonthSummaryDto>();
    }
}
