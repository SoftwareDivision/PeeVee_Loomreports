using System.Collections.Generic;

namespace PeeVee.API.DTOs
{
    public class AverageReportDto
    {
        public List<WarpCountDto> WarpCount { get; set; } = new();
        public List<WeftCountDto> WeftCount { get; set; } = new();
        public List<GlmDto> Glm { get; set; } = new();
        public List<GsmDto> Gsm { get; set; } = new();
    }

    public class WarpCountDto
    {
        public int Id { get; set; }
        public required string SortNo { get; set; }
        public required string Description { get; set; }
        public required string WarpCount { get; set; }
        public int LoomCount { get; set; }
    }

    public class WeftCountDto
    {
        public int Id { get; set; }
        public required string SortNo { get; set; }
        public required string Description { get; set; }
        public required string WeftCount { get; set; }
        public int LoomCount { get; set; }
    }

    public class GlmDto
    {
        public int Id { get; set; }
        public required string SortNo { get; set; }
        public decimal WarpGlm { get; set; }
        public decimal WeftGlm { get; set; }
        public decimal TotalGlm { get; set; }
        public int LoomCount { get; set; }
    }

    public class GsmDto
    {
        public int Id { get; set; }
        public required string SortNo { get; set; }
        public decimal WarpGsm { get; set; }
        public decimal WeftGsm { get; set; }
        public decimal TotalGsm { get; set; }
        public int LoomCount { get; set; }
    }
}
