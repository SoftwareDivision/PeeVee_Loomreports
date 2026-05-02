using Microsoft.EntityFrameworkCore;

namespace PeeVee.API.Models.PPC
{
    // ── PPC LoomStatus ────────────────────────────────────────────────────────
    public class PpcLoomStatus
    {
        public int id { get; set; }
        public string? sort { get; set; }
        public string? loom { get; set; }
        public double? rpm { get; set; }
        public double? efficiency { get; set; }
        public DateTime? productiondate { get; set; }
        public string? shift { get; set; }
    }

    // ── PPC DailyReport ───────────────────────────────────────────────────────
    public class PpcDailyReport
    {
        public int      id               { get; set; }
        public DateTime? ddate           { get; set; }
        public string?  avgepi          { get; set; }
        public string?  uptodateepi     { get; set; }
        public string?  avgppi          { get; set; }
        public string?  uptodateppi     { get; set; }
        public string?  avgrpm          { get; set; }
        public string?  uptodaterpm     { get; set; }
        public string?  avgeff          { get; set; }
        public string?  uptodateeff     { get; set; }
        public string?  wrgprod         { get; set; }
        public string?  uptodatewrgprod { get; set; }
        public string?  prodsqmtr       { get; set; }
        public string?  uptodateprodsqmtr { get; set; }
        public string?  sizingprod      { get; set; }
        public string?  sizingavgprod   { get; set; }
        public string?  warpsetlength   { get; set; }
        public string?  avgwarpsetlength { get; set; }
        public string?  pnplrlooom      { get; set; }
        public string?  flrloom         { get; set; }
        public string?  jrlloom         { get; set; }
        public string?  njrloom         { get; set; }
        public DateTime? gendate        { get; set; }
        public string?  rel             { get; set; }
    }

    // ── PPC ReedMaster ────────────────────────────────────────────────────────
    public class PpcReedMaster
    {
        public int id { get; set; }
        public string? reed_type { get; set; }
        public string? reed_count { get; set; }
        public string? total { get; set; }
    }

    // ── PPC YarnMaster ────────────────────────────────────────────────────────
    public class PpcYarnMaster
    {
        public int id { get; set; }
        public string? yarn_type { get; set; }
        public string? count { get; set; }
        public string? material_type { get; set; }
        public string? cone_wt { get; set; }
        public string? blend_per { get; set; }
        public string? blend_type { get; set; }
        public string? countnew { get; set; }
    }

    // ── PPC SortMaster ────────────────────────────────────────────────────────
    public class PpcSortMaster
    {
        public int id { get; set; }
        public string? sort_no { get; set; }
        public string? reedcount { get; set; }
        public string? reed_space { get; set; }
        public string? weave { get; set; }
        public string? direction { get; set; }
        public string? warp_count_1 { get; set; }
        public string? warp_yarn_type_1 { get; set; }
        public string? weft_count_1 { get; set; }
        public string? weft_yarn_type_1 { get; set; }
        public string? ends_inch_1 { get; set; }
        public string? picks_inch_1 { get; set; }
    }

    // ── PPC Advice ────────────────────────────────────────────────────────────
    public class PpcAdvice
    {
        public int id { get; set; }
        public string? sortno { get; set; }
        public string? loomreedspace { get; set; }
        public string? loomepi_1 { get; set; }
        public string? loompick_1 { get; set; }
        public string? warp_count_1 { get; set; }
        public string? warp_yarn_type_1 { get; set; }
        public string? weft_count_1 { get; set; }
        public string? weft_yarn_type_1 { get; set; }
    }
}
