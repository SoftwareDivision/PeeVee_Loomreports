using Microsoft.EntityFrameworkCore;

namespace PeeVee.API.Models.PPC
{
    // ── PPC LoomStatus ────────────────────────────────────────────────────────
    public class PpcLoomStatus
    {
        public int id { get; set; }
        public DateTime? productiondate { get; set; }
        public string? shift { get; set; }
        public string? sort { get; set; }
        public string? loom { get; set; }
        public string? beam { get; set; }
        public double? rpm { get; set; }
        public double? efficiency { get; set; }
        public double? productionmtr { get; set; }
        public string? month { get; set; }
        public string? quarter { get; set; }
        public string? genyear { get; set; }
        public string? mfgdt { get; set; }
        public string? mfgtime { get; set; }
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
        public string? warp_count_2 { get; set; }
        public string? warp_yarn_type_2 { get; set; }
        public string? weft_count_1 { get; set; }
        public string? weft_yarn_type_1 { get; set; }
        public string? weft_count_2 { get; set; }
        public string? weft_yarn_type_2 { get; set; }
        public string? weft_count_3 { get; set; }
        public string? weft_yarn_type_3 { get; set; }
        public string? ends_inch_1 { get; set; }
        public string? ends_inch_2 { get; set; }
        public string? picks_inch_1 { get; set; }
        public string? picks_inch_2 { get; set; }
        public string? picks_inch_3 { get; set; }
    }

    // ── PPC Advice Full ───────────────────────────────────────────────────────
    public class PpcAdviceFull
    {
        public int id { get; set; }
        public string? adviceno { get; set; }
        public DateTime? advicedate { get; set; }
        public string? advicetype { get; set; }
        public string? sortno { get; set; }
        public string? customer_name { get; set; }
        public string? quantity { get; set; }
        public DateTime? mfgdt { get; set; }
        public string? compflag { get; set; }
        public string? loomreedspace { get; set; }
        public string? remark { get; set; }
        public string? revised { get; set; }
        public string? warp_count_1 { get; set; }
        public string? warp_yarn_type_1 { get; set; }
        public string? warp_count_2 { get; set; }
        public string? warp_yarn_type_2 { get; set; }
        public string? weft_count_1 { get; set; }
        public string? weft_yarn_type_1 { get; set; }
        public string? weft_count_2 { get; set; }
        public string? weft_yarn_type_2 { get; set; }
        public string? weft_count_3 { get; set; }
        public string? weft_yarn_type_3 { get; set; }
        public string? loomepi_1 { get; set; }
        public string? loomepi_2 { get; set; }
        public string? loompick_1 { get; set; }
        public string? loompick_2 { get; set; }
        public string? loompick_3 { get; set; }
    }

    // ── PPC Yarn Requirement ──────────────────────────────────────────────────
    public class PpcYarnRequirement
    {
        public int id { get; set; }
        public string? orderno { get; set; }
        public DateTime? orderdate { get; set; }
        public string? partyname { get; set; }
        public string? sortno { get; set; }
        public string? quality { get; set; }
        public string? quantity { get; set; }
        public string? deliveryschedule { get; set; }
        public string? warp_yarn_req_count1 { get; set; }
        public string? warp_yarn_req_count2 { get; set; }
        public string? weft_yarn_req_count1 { get; set; }
        public string? weft_yarn_req_count2 { get; set; }
        public string? weft_yarn_req_count3 { get; set; }
        public string? warping_per { get; set; }
        public string? total_req_warping_sets { get; set; }
        public string? upto_date_warping_sets { get; set; }
        public string? reaming_warping_sets { get; set; }
        public string? req_bal_warp_yarn_qty_count1 { get; set; }
        public string? req_bal_warp_yarn_qty_count2 { get; set; }
        public string? month { get; set; }
        public string? quarter { get; set; }
        public string? genyear { get; set; }
        public DateTime? mfgdt { get; set; }
        public string? mfgtime { get; set; }
        public string? compflag { get; set; }
    }

    // ── PPC Warp Program ──────────────────────────────────────────────────────
    public class PpcWarpProgram
    {
        public int id { get; set; }
        public string? orderno { get; set; }
        public DateTime? orderdate { get; set; }
        public string? partyname { get; set; }
        public string? sortno { get; set; }
        public string? orderqty { get; set; }
        public string? warpingper { get; set; }
        public string? total { get; set; }
        public string? yarnreqid { get; set; }
        public string? month { get; set; }
        public string? quarter { get; set; }
        public string? genyear { get; set; }
        public DateTime? mfgdt { get; set; }
        public string? mfgtime { get; set; }
    }

    // ── PPC Loom Production ───────────────────────────────────────────────────
    public class PpcWeftRequirement
    {
        public int id { get; set; }
        public DateTime? report_date { get; set; }
        public string? count { get; set; }
        public string? material_type { get; set; }
        public double? no_of_looms { get; set; }
        public double? weft_required_qty { get; set; }
        public double? cone_wt { get; set; }
        public double? no_of_cones { get; set; }
        public double? total { get; set; }
    }

    public class PpcLoomProduction
    {
        public int id { get; set; }
        public DateTime? productiondate { get; set; }
        public string? sort { get; set; }
        public string? loom { get; set; }
        public string? beam { get; set; }
        public double? rpm { get; set; }
        public double? efficiency { get; set; }
        public double? productionmtr { get; set; }
        public string? month { get; set; }
        public string? quarter { get; set; }
        public string? genyear { get; set; }
        public DateTime? mfgdt { get; set; }
        public string? mfgtime { get; set; }
    }

    // ── PPC SubSort ──────────────────────────────────────────────────────────
    public class PpcSubSort
    {
        public int id { get; set; }
        public string? adviceno { get; set; }
        public DateTime? advicedate { get; set; }
        public string? advicetype { get; set; }
        public string? sortno { get; set; }
        public string? customer_name { get; set; }
        public string? quantity { get; set; }
        public DateTime? mfgdt { get; set; }
        public string? compflag { get; set; }
        public string? loomreedspace { get; set; }
        public string? remark { get; set; }
        public string? warp_count_1 { get; set; }
        public string? warp_yarn_type_1 { get; set; }
        public string? warp_count_2 { get; set; }
        public string? warp_yarn_type_2 { get; set; }
        public string? weft_count_1 { get; set; }
        public string? weft_yarn_type_1 { get; set; }
        public string? weft_count_2 { get; set; }
        public string? weft_yarn_type_2 { get; set; }
        public string? weft_count_3 { get; set; }
        public string? weft_yarn_type_3 { get; set; }
        public string? loomepi_1 { get; set; }
        public string? loomepi_2 { get; set; }
        public string? loompick_1 { get; set; }
        public string? loompick_2 { get; set; }
        public string? loompick_3 { get; set; }
    }

    // ── PPC Revised Advice ────────────────────────────────────────────────────
    public class PpcRevisedAdvice
    {
        public int id { get; set; }
        public string? adviceno { get; set; }
        public DateTime? advicedate { get; set; }
        public string? advicetype { get; set; }
        public string? sortno { get; set; }
        public string? customer_name { get; set; }
        public string? quantity { get; set; }
        public DateTime? mfgdt { get; set; }
        public string? compflag { get; set; }
        public string? loomreedspace { get; set; }
        public string? remark { get; set; }
    }
}
