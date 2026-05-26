using System;
using System.Collections.Generic;
using PeeVee.API.Models.Domain;

namespace PeeVee.API.DTOs
{
    public class TestingReportResultDto
    {
        public List<TestingGroupDetailDto> Groups { get; set; } = new();
        public List<TestingGroupDetailDto> ShiftSummaries { get; set; } = new();
        public List<TestingGroupDetailDto> PlantAverages { get; set; } = new();
        public List<TestingGroupDetailDto> LoomDetails { get; set; } = new();
        public RawDataSourceDto RawData { get; set; } = new();
        public DateTime GeneratedAt { get; set; } = DateTime.UtcNow;
    }

    public class RawDataSourceDto
    {
        public List<LoomGroups> LoomGroups { get; set; } = new();
        public List<DailyProduction> ProductionRecords { get; set; } = new();
        public List<LoomStatus> LoomStatusRecords { get; set; } = new();
    }

    public class TestingGroupDetailDto
    {
        public string GroupName { get; set; } = string.Empty;
        public DateOnly Date { get; set; }
        public string Shift { get; set; } = string.Empty;
        public string LoomNo { get; set; } = string.Empty;
        public string SortNo { get; set; } = string.Empty;
        
        // Basic Stats
        public int TotalLooms { get; set; }
        public int RunningLooms { get; set; }
        public decimal AvgRPM { get; set; }
        public decimal ActualProduction { get; set; }
        public decimal AvgEPI { get; set; }
        public decimal AvgPPI { get; set; }
        
        // Calculated
        public decimal CalculatedProduction { get; set; }
        public decimal Efficiency { get; set; }
        
        // MTD / Up-to-Date fields
        public decimal MtdAvgRPM { get; set; }
        public decimal MtdActualProduction { get; set; }
        public decimal MtdAvgEPI { get; set; }
        public decimal MtdAvgPPI { get; set; }
        public decimal MtdCalculatedProduction { get; set; }
        public decimal MtdEfficiency { get; set; }
        public decimal TotalPick { get; set; }
        public decimal MtdTotalPick { get; set; }
        
        // Step-by-Step Breakdown
        public List<CalculationStepDto> Steps { get; set; } = new();
        
        // Validations
        public List<ValidationMessageDto> Validations { get; set; } = new();
    }

    public class CalculationStepDto
    {
        public int Number { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Formula { get; set; } = string.Empty;
        public string Substitution { get; set; } = string.Empty;
        public string Result { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
    }

    public class ValidationMessageDto
    {
        public string Type { get; set; } = "Info"; // Info, Warning, Error
        public string Message { get; set; } = string.Empty;
    }
}
