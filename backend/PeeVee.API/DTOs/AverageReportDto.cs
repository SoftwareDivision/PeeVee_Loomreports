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
        public string SortNo { get; set; }
        public string Description { get; set; }
        public string WarpCount { get; set; }
        public int LoomCount { get; set; }
    }

    public class WeftCountDto
    {
        public int Id { get; set; }
        public string SortNo { get; set; }
        public string Description { get; set; }
        public string WeftCount { get; set; }
        public int LoomCount { get; set; }
    }

    public class GlmDto
    {
        public int Id { get; set; }
        public string SortNo { get; set; }
        public double WarpGlm { get; set; }
        public double WeftGlm { get; set; }
        public double TotalGlm { get; set; }
        public int LoomCount { get; set; }
    }

    public class GsmDto
    {
        public int Id { get; set; }
        public string SortNo { get; set; }
        public double WarpGsm { get; set; }
        public double WeftGsm { get; set; }
        public double TotalGsm { get; set; }
        public int LoomCount { get; set; }
    }
}
