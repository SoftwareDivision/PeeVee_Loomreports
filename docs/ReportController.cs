using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Rendering;
using PEEVEE_PPC.Data;
using PEEVEE_PPC.Models;

namespace PEEVEE_PPC.Controllers.API
{
    [Route("api/[controller]")]
    [ApiController]
    public class ReportController : ControllerBase
    {
        private readonly ApplicationDbContext _context;

        public ReportController(ApplicationDbContext context)
        {
            _context = context;
        }


        [HttpPost("GetDataGLM")]
        public async Task<IActionResult> GetDataGLMAPI([FromBody] GLMDateRequest request)
        {

            LoomStatusModel loomStatusModel = new LoomStatusModel();

            DateTime startDate = request?.FromDate?.Date ?? DateTime.Now.Date;
            DateTime endDate = request?.ToDate?.Date ?? DateTime.Now.Date;


            var groupedData1 = _context.LoomStatus
                                        .GroupJoin(
                                            _context.SortMaster,
                                            loomStatus => loomStatus.sort,
                                            sortMaster => sortMaster.sort_no,
                                            (loomStatus, sortMasterGroup) => new { LoomStatus = loomStatus, SortMasterGroup = sortMasterGroup }
                                        )
                                        .SelectMany(
                                            joined => joined.SortMasterGroup.DefaultIfEmpty(), // Left Outer Join
                                            (joined, sortMaster) => new { LoomStatus = joined.LoomStatus, SortMaster = sortMaster }
                                        )
                                        .Where(joined =>joined.LoomStatus.productiondate >= startDate && joined.LoomStatus.productiondate <= endDate)
                                        .GroupBy(joined => joined.LoomStatus.sort)
                                        .Select(group => new GroupedLoomStatus
                                        {
                                            SortNo = group.Key,
                                            AllLooms = group.Select(item => item.LoomStatus.loom).ToList(),
                                            loomcount = group.Select(item => item.LoomStatus.loom).Distinct().Count(),
                                            AvgRPM = group.Average(item => item.LoomStatus.rpm),
                                            AvgEfficiency = group.Average(item => item.LoomStatus.efficiency),
                                            Desc = group.Select(sm => sm.SortMaster != null ? sm.SortMaster.warp_count_1 + sm.SortMaster.warp_yarn_type_1 + (string.IsNullOrWhiteSpace(sm.SortMaster.warp_count_2) ? null : " + " + sm.SortMaster.warp_count_2 + " " + sm.SortMaster.warp_yarn_type_2) + " X " +
                                               sm.SortMaster.weft_count_1 + sm.SortMaster.warp_yarn_type_1 + (string.IsNullOrWhiteSpace(sm.SortMaster.weft_count_2) ? null : " + " + sm.SortMaster.weft_count_2 + sm.SortMaster.weft_yarn_type_2) +
                                               (string.IsNullOrWhiteSpace(sm.SortMaster.weft_count_3) ? null : " + " + sm.SortMaster.weft_count_3 + sm.SortMaster.weft_yarn_type_3) +
                                               " / " + sm.SortMaster.reedcount + "/" + sm.SortMaster.noofends_dent + " X " + (sm.SortMaster.picks_inch_1 + sm.SortMaster.picks_inch_2 + sm.SortMaster.picks_inch_3) +
                                               " , " + sm.SortMaster.weave + " " + sm.SortMaster.direction : "No Data").FirstOrDefault()
                                        })
                                        .OrderBy(e => e.SortNo);


            loomStatusModel.loomStatuses = groupedData1.ToList();


            var gLMGSMReport = new List<GLMGSMReport>();

            foreach (var item in loomStatusModel.loomStatuses)
            {
                var advice = _context.Advices.FirstOrDefault(e => e.sortno == item.SortNo);
                var subadvice = advice == null
                    ? _context.SubSort.FirstOrDefault(e => e.sortno == item.SortNo)
                    : null;
                var sortmaster = (advice == null && subadvice == null)
                    ? _context.SortMaster.FirstOrDefault(e => e.sort_no == item.SortNo)
                    : null;

                if (advice == null && subadvice == null && sortmaster == null)
                    continue;

                double reedSpace = advice != null
                    ? Convert.ToDouble(advice.loomreedspace)
                    : subadvice != null
                        ? Convert.ToDouble(subadvice.loomreedspace)
                        : Convert.ToDouble(sortmaster.reed_space);

                string GetCount(string count, string type)
                {
                    var val = _context.YarnMaster
                        .Where(x => x.count == count && x.material_type == type)
                        .Select(x => x.countnew)
                        .FirstOrDefault();

                    return string.IsNullOrWhiteSpace(val) ? count : val;
                }

                double Warp(double epi, string count, string type)
                    => ((epi * reedSpace / 1693 / Convert.ToDouble(GetCount(count, type))) * 1.1) * 1000;

                double Weft(double pick, string count, string type)
                    => (pick * reedSpace / 1693 / Convert.ToDouble(GetCount(count, type))) * 1000;

                double warp1 = advice != null
                    ? Warp(Convert.ToDouble(advice.loomepi_1), advice.warp_count_1, advice.warp_yarn_type_1)
                    : subadvice != null
                        ? Warp(Convert.ToDouble(subadvice.loomepi_1), subadvice.warp_count_1, subadvice.warp_yarn_type_1)
                        : Warp(Convert.ToDouble(sortmaster.ends_inch_1), sortmaster.warp_count_1, sortmaster.warp_yarn_type_1);

                double warp2 = 0;
                string epi2 = advice?.loomepi_2 ?? subadvice?.loomepi_2 ?? sortmaster?.ends_inch_2;
                if (!string.IsNullOrWhiteSpace(epi2) && epi2 != "-")
                {
                    warp2 = advice != null
                        ? Warp(Convert.ToDouble(epi2), advice.warp_count_2, advice.warp_yarn_type_2)
                        : subadvice != null
                            ? Warp(Convert.ToDouble(epi2), subadvice.warp_count_2, subadvice.warp_yarn_type_2)
                            : Warp(Convert.ToDouble(epi2), sortmaster.warp_count_2, sortmaster.warp_yarn_type_2);
                }

                double weft1 = advice != null
                    ? Weft(Convert.ToDouble(advice.loompick_1), advice.weft_count_1, advice.weft_yarn_type_1)
                    : subadvice != null
                        ? Weft(Convert.ToDouble(subadvice.loompick_1), subadvice.weft_count_1, subadvice.weft_yarn_type_1)
                        : Weft(Convert.ToDouble(sortmaster.picks_inch_1), sortmaster.weft_count_1, sortmaster.weft_yarn_type_1);

                double weft2 = 0;
                string pick2 = advice?.loompick_2 ?? subadvice?.loompick_2 ?? sortmaster?.picks_inch_2;
                if (!string.IsNullOrWhiteSpace(pick2) && pick2 != "-")
                {
                    weft2 = advice != null
                        ? Weft(Convert.ToDouble(pick2), advice.weft_count_2, advice.weft_yarn_type_2)
                        : subadvice != null
                            ? Weft(Convert.ToDouble(pick2), subadvice.weft_count_2, subadvice.weft_yarn_type_2)
                            : Weft(Convert.ToDouble(pick2), sortmaster.weft_count_2, sortmaster.weft_yarn_type_2);
                }

                double weft3 = 0;
                string pick3 = advice?.loompick_3 ?? subadvice?.loompick_3 ?? sortmaster?.picks_inch_3;
                if (!string.IsNullOrWhiteSpace(pick3) && pick3 != "-")
                {
                    weft3 = advice != null
                        ? Weft(Convert.ToDouble(pick3), advice.weft_count_3, advice.weft_yarn_type_3)
                        : subadvice != null
                            ? Weft(Convert.ToDouble(pick3), subadvice.weft_count_3, subadvice.weft_yarn_type_3)
                            : Weft(Convert.ToDouble(pick3), sortmaster.weft_count_3, sortmaster.weft_yarn_type_3);
                }

                int looms = Convert.ToInt32(item.loomcount);

                gLMGSMReport.Add(new GLMGSMReport
                {
                    sort = item.SortNo,
                    loom = looms,
                    warpglm1 = Math.Round(warp1, 2),
                    warpglm2 = Math.Round(warp2, 2),
                    totalwarpglm = Math.Round(warp1 + warp2, 2),
                    finaltotalwarpglm = Math.Round((warp1 + warp2) * looms, 2),
                    weftglm1 = Math.Round(weft1, 2),
                    weftglm2 = Math.Round(weft2, 2),
                    weftglm3 = Math.Round(weft3, 2),
                    totalweftglm = Math.Round(weft1 + weft2 + weft3, 2),
                    finaltotalweftglm = Math.Round((weft1 + weft2 + weft3) * looms, 2)
                });
            }


            var avgwarpglm = Math.Round(gLMGSMReport.Sum(e => e.finaltotalwarpglm) / gLMGSMReport.Sum(e => e.loom), 2);
            var avgweftglm = Math.Round(gLMGSMReport.Sum(e => e.finaltotalweftglm) / gLMGSMReport.Sum(e => e.loom), 2);
            var avgglm = Math.Round((gLMGSMReport.Sum(e => e.finaltotalwarpglm) / gLMGSMReport.Sum(e => e.loom)) + (gLMGSMReport.Sum(e => e.finaltotalweftglm) / gLMGSMReport.Sum(e => e.loom)), 2);
            // Your data retrieval logic goes here, returning JSON

            if (avgwarpglm == null || double.IsNaN(avgwarpglm))
            {
                avgwarpglm = 0;
            }

            if (avgweftglm == null || double.IsNaN(avgweftglm))
            {
                avgweftglm = 0;
            }

            if (avgglm == null || double.IsNaN(avgglm))
            {
                avgglm = 0;
            }

            var data = new
            {
                labels = new[] { "Avg Warp GLM", "Avg Weft GLM", "Avg GLM" },
                series = new[] { avgwarpglm, avgweftglm, avgglm }
            };

            return Ok(new
            {
                labels = new[] { "Avg Warp GLM", "Avg Weft GLM", "Avg GLM" },
                series = new[] { avgwarpglm, avgweftglm, avgglm }
            });
        }

        [HttpPost("GetDataGSM")]
        public async Task<IActionResult> GetDataGSMAPI([FromBody] GSMDateRequest request)
        {

            LoomStatusModel loomStatusModel = new LoomStatusModel();

            DateTime startDate = request?.FromDate?.Date ?? DateTime.Now.Date;
            DateTime endDate = request?.ToDate?.Date ?? DateTime.Now.Date;


            var groupedData1 = _context.LoomStatus
                                        .GroupJoin(
                                            _context.SortMaster,
                                            loomStatus => loomStatus.sort,
                                            sortMaster => sortMaster.sort_no,
                                            (loomStatus, sortMasterGroup) => new { LoomStatus = loomStatus, SortMasterGroup = sortMasterGroup }
                                        )
                                        .SelectMany(
                                            joined => joined.SortMasterGroup.DefaultIfEmpty(), // Left Outer Join
                                            (joined, sortMaster) => new { LoomStatus = joined.LoomStatus, SortMaster = sortMaster }
                                        )
                                        .Where(joined => joined.LoomStatus.productiondate >= startDate && joined.LoomStatus.productiondate <= endDate)
                                        .GroupBy(joined => joined.LoomStatus.sort)
                                        .Select(group => new GroupedLoomStatus
                                        {
                                            SortNo = group.Key,
                                            AllLooms = group.Select(item => item.LoomStatus.loom).ToList(),
                                            loomcount = group.Select(item => item.LoomStatus.loom).Distinct().Count(),
                                            AvgRPM = group.Average(item => item.LoomStatus.rpm),
                                            AvgEfficiency = group.Average(item => item.LoomStatus.efficiency),
                                            Desc = group.Select(sm => sm.SortMaster != null ? sm.SortMaster.warp_count_1 + sm.SortMaster.warp_yarn_type_1 + (string.IsNullOrWhiteSpace(sm.SortMaster.warp_count_2) ? null : " + " + sm.SortMaster.warp_count_2 + " " + sm.SortMaster.warp_yarn_type_2) + " X " +
                                               sm.SortMaster.weft_count_1 + sm.SortMaster.warp_yarn_type_1 + (string.IsNullOrWhiteSpace(sm.SortMaster.weft_count_2) ? null : " + " + sm.SortMaster.weft_count_2 + sm.SortMaster.weft_yarn_type_2) +
                                               (string.IsNullOrWhiteSpace(sm.SortMaster.weft_count_3) ? null : " + " + sm.SortMaster.weft_count_3 + sm.SortMaster.weft_yarn_type_3) +
                                               " / " + sm.SortMaster.reedcount + "/" + sm.SortMaster.noofends_dent + " X " + (sm.SortMaster.picks_inch_1 + sm.SortMaster.picks_inch_2 + sm.SortMaster.picks_inch_3) +
                                               " , " + sm.SortMaster.weave + " " + sm.SortMaster.direction : "No Data").FirstOrDefault()
                                        })
                                        .OrderBy(e => e.SortNo);


            loomStatusModel.loomStatuses = groupedData1.ToList();


            var gLMGSMReport = new List<GLMGSMReport>();

            foreach (var item in loomStatusModel.loomStatuses)
            {
                var advice = _context.Advices.Where(e => e.sortno == item.SortNo).FirstOrDefault();

                if (advice != null)
                {
                    double warp1GLM = 0;
                    try
                    {
                        var warpcount1 = _context.YarnMaster.Where(e => e.count == advice.warp_count_1 && e.material_type == advice.warp_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                        if (warpcount1 == null)
                        {
                            warpcount1 = advice.warp_count_1;
                        }

                        warp1GLM = (Convert.ToDouble(advice.loomepi_1) / Convert.ToDouble(warpcount1)) * 25.6;
                    }
                    catch (Exception ex)
                    {
                        var str = ex.ToString();
                    }



                    double warp2GLM = 0;
                    if ((!string.IsNullOrWhiteSpace(advice.loomepi_2)) && (advice.loomepi_2 != "") && (advice.loomepi_2 != "-") && (advice.loomepi_2 != null))
                    {
                        var warpcount2 = _context.YarnMaster.Where(e => e.count == advice.warp_count_2 && e.material_type == advice.warp_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                        if (warpcount2 == null)
                        {
                            warpcount2 = advice.warp_count_2;
                        }

                        warp2GLM = (Convert.ToDouble(advice.loomepi_2) / Convert.ToDouble(warpcount2)) * 25.6;
                    }

                    var totalwarpglm = warp1GLM + warp2GLM;

                    double weft1GLM = 0;
                    try
                    {
                        var weftcount1 = _context.YarnMaster.Where(e => e.count == advice.weft_count_1 && e.material_type == advice.weft_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                        if (weftcount1 == null)
                        {
                            weftcount1 = advice.weft_count_1;
                        }

                        weft1GLM = (Convert.ToDouble(advice.loompick_1) / Convert.ToDouble(weftcount1)) * 25.6;
                    }
                    catch (Exception ex)
                    {
                    }


                    double weft2GLM = 0;
                    if (!string.IsNullOrWhiteSpace(advice.loompick_2) && advice.loompick_2 != "" && advice.loompick_2 != "-" && advice.loompick_2 != null)
                    {
                        var weftcount2 = _context.YarnMaster.Where(e => e.count == advice.weft_count_2 && e.material_type == advice.weft_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                        if (weftcount2 == null)
                        {
                            weftcount2 = advice.weft_count_2;
                        }

                        weft2GLM = (Convert.ToDouble(advice.loompick_2) / Convert.ToDouble(weftcount2)) * 25.6;
                    }

                    double weft3GLM = 0;
                    if (!string.IsNullOrWhiteSpace(advice.loompick_3) && advice.loompick_3 != "" && advice.loompick_3 != "-" && advice.loompick_3 != null)
                    {
                        var weftcount3 = _context.YarnMaster.Where(e => e.count == advice.weft_count_3 && e.material_type == advice.weft_yarn_type_3).Select(e => e.countnew).FirstOrDefault();

                        if (weftcount3 == null)
                        {
                            weftcount3 = advice.weft_count_3;
                        }

                        weft3GLM = (Convert.ToDouble(advice.loompick_3) / Convert.ToDouble(weftcount3)) * 25.6;
                    }

                    var totalweftglm = weft1GLM + weft2GLM + weft3GLM;

                    int allLooms = 0;

                    allLooms = Convert.ToInt32(item.loomcount);

                    try
                    {
                        var newglmgsm = new GLMGSMReport
                        {
                            sort = item.SortNo,
                            loom = allLooms,
                            warpglm1 = Math.Round(warp1GLM, 2), // Round to 2 decimal places
                            warpglm2 = Math.Round(warp2GLM, 2), // Round to 2 decimal places
                            totalwarpglm = Math.Round(warp1GLM + warp2GLM, 2), // Round to 2 decimal places
                            finaltotalwarpglm = Math.Round((warp1GLM + warp2GLM) * allLooms, 2), // Round to 2 decimal places
                            weftglm1 = Math.Round(weft1GLM, 2), // Round to 2 decimal places
                            weftglm2 = Math.Round(weft2GLM, 2), // Round to 2 decimal places
                            weftglm3 = Math.Round(weft3GLM, 2), // Round to 2 decimal places
                            totalweftglm = Math.Round(weft1GLM + weft2GLM + weft3GLM, 2), // Round to 2 decimal places
                            finaltotalweftglm = Math.Round((weft1GLM + weft2GLM + weft3GLM) * allLooms, 2) // Round to 2 decimal places
                        };



                        gLMGSMReport.Add(newglmgsm);
                    }
                    catch (Exception ex)
                    {
                        var str = ex.Message.ToString();
                    }


                }
                else
                {
                    var subadvice = _context.SubSort.Where(e => e.sortno == item.SortNo).FirstOrDefault();

                    if (subadvice != null)
                    {
                        double warp1GLM = 0;
                        try
                        {
                            var warpcount1 = _context.YarnMaster.Where(e => e.count == subadvice.warp_count_1 && e.material_type == subadvice.warp_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                            if (warpcount1 == null)
                            {
                                warpcount1 = subadvice.warp_count_1;
                            }

                            warp1GLM = ((Convert.ToDouble(subadvice.loomepi_1) / Convert.ToDouble(warpcount1)) * 1.1) * 25.6;
                        }
                        catch (Exception ex)
                        {
                            var str = ex.ToString();
                        }



                        double warp2GLM = 0;
                        if ((!string.IsNullOrWhiteSpace(subadvice.loomepi_2)) && (subadvice.loomepi_2 != "") && (subadvice.loomepi_2 != "-") && (subadvice.loomepi_2 != null))
                        {
                            var warpcount2 = _context.YarnMaster.Where(e => e.count == subadvice.warp_count_2 && e.material_type == subadvice.warp_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                            if (warpcount2 == null)
                            {
                                warpcount2 = subadvice.warp_count_2;
                            }

                            warp2GLM = ((Convert.ToDouble(subadvice.loomepi_2) / Convert.ToDouble(warpcount2)) * 1.1) * 25.6;
                        }

                        var totalwarpglm = warp1GLM + warp2GLM;

                        double weft1GLM = 0;
                        try
                        {
                            var weftcount1 = _context.YarnMaster.Where(e => e.count == subadvice.weft_count_1 && e.material_type == subadvice.weft_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                            if (weftcount1 == null)
                            {
                                weftcount1 = subadvice.weft_count_1;
                            }

                            weft1GLM = (Convert.ToDouble(subadvice.loompick_1) / Convert.ToDouble(weftcount1)) * 25.6;
                        }
                        catch (Exception ex)
                        {
                        }


                        double weft2GLM = 0;
                        if (!string.IsNullOrWhiteSpace(subadvice.loompick_2) && subadvice.loompick_2 != "" && subadvice.loompick_2 != "-" && subadvice.loompick_2 != null)
                        {
                            var weftcount2 = _context.YarnMaster.Where(e => e.count == subadvice.weft_count_2 && e.material_type == subadvice.weft_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                            if (weftcount2 == null)
                            {
                                weftcount2 = subadvice.weft_count_2;
                            }

                            weft2GLM = (Convert.ToDouble(subadvice.loompick_2) / Convert.ToDouble(weftcount2)) * 25.6;
                        }

                        double weft3GLM = 0;
                        if (!string.IsNullOrWhiteSpace(subadvice.loompick_3) && subadvice.loompick_3 != "" && subadvice.loompick_3 != "-" && subadvice.loompick_3 != null)
                        {
                            var weftcount3 = _context.YarnMaster.Where(e => e.count == subadvice.weft_count_3 && e.material_type == subadvice.weft_yarn_type_3).Select(e => e.countnew).FirstOrDefault();

                            if (weftcount3 == null)
                            {
                                weftcount3 = subadvice.weft_count_3;
                            }

                            weft3GLM = (Convert.ToDouble(subadvice.loompick_3) / Convert.ToDouble(weftcount3)) * 25.6;
                        }

                        var totalweftglm = weft1GLM + weft2GLM + weft3GLM;

                        int allLooms = 0;

                        allLooms = Convert.ToInt32(item.loomcount);

                        try
                        {
                            var newglmgsm = new GLMGSMReport
                            {
                                sort = item.SortNo,
                                loom = allLooms,
                                warpglm1 = Math.Round(warp1GLM, 2), // Round to 2 decimal places
                                warpglm2 = Math.Round(warp2GLM, 2), // Round to 2 decimal places
                                totalwarpglm = Math.Round(warp1GLM + warp2GLM, 2), // Round to 2 decimal places
                                finaltotalwarpglm = Math.Round((warp1GLM + warp2GLM) * allLooms, 2), // Round to 2 decimal places
                                weftglm1 = Math.Round(weft1GLM, 2), // Round to 2 decimal places
                                weftglm2 = Math.Round(weft2GLM, 2), // Round to 2 decimal places
                                weftglm3 = Math.Round(weft3GLM, 2), // Round to 2 decimal places
                                totalweftglm = Math.Round(weft1GLM + weft2GLM + weft3GLM, 2), // Round to 2 decimal places
                                finaltotalweftglm = Math.Round((weft1GLM + weft2GLM + weft3GLM) * allLooms, 2) // Round to 2 decimal places
                            };



                            gLMGSMReport.Add(newglmgsm);
                        }
                        catch (Exception ex)
                        {
                            var str = ex.Message.ToString();
                        }
                    }
                    else
                    {

                        var sortmaster = _context.SortMaster.Where(e => e.sort_no == item.SortNo).FirstOrDefault();

                        if (sortmaster != null)
                        {
                            double warp1GLM = 0;
                            try
                            {
                                var warpcount1 = _context.YarnMaster.Where(e => e.count == sortmaster.warp_count_1 && e.material_type == sortmaster.warp_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                                if (warpcount1 == null)
                                {
                                    warpcount1 = sortmaster.warp_count_1;
                                }

                                warp1GLM = ((Convert.ToDouble(sortmaster.ends_inch_1) / Convert.ToDouble(warpcount1)) * 1.1) * 25.6;
                            }
                            catch (Exception ex)
                            {
                                var str = ex.ToString();
                            }



                            double warp2GLM = 0;
                            if ((!string.IsNullOrWhiteSpace(sortmaster.ends_inch_2)) && (sortmaster.ends_inch_2 != "") && (sortmaster.ends_inch_2 != "-") && (sortmaster.ends_inch_2 != null))
                            {
                                var warpcount2 = _context.YarnMaster.Where(e => e.count == sortmaster.warp_count_2 && e.material_type == sortmaster.warp_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                                if (warpcount2 == null)
                                {
                                    warpcount2 = sortmaster.warp_count_2;
                                }

                                warp2GLM = ((Convert.ToDouble(sortmaster.ends_inch_1) / Convert.ToDouble(warpcount2)) * 1.1) * 25.6;
                            }

                            var totalwarpglm = warp1GLM + warp2GLM;

                            double weft1GLM = 0;
                            try
                            {
                                var weftcount1 = _context.YarnMaster.Where(e => e.count == sortmaster.weft_count_1 && e.material_type == sortmaster.weft_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                                if (weftcount1 == null)
                                {
                                    weftcount1 = sortmaster.weft_count_1;
                                }

                                weft1GLM = (Convert.ToDouble(sortmaster.picks_inch_1) / Convert.ToDouble(weftcount1)) * 25.6;
                            }
                            catch (Exception ex)
                            {
                            }


                            double weft2GLM = 0;
                            if (!string.IsNullOrWhiteSpace(sortmaster.picks_inch_2) && sortmaster.picks_inch_2 != "" && sortmaster.picks_inch_2 != "-" && sortmaster.picks_inch_2 != null)
                            {
                                var weftcount2 = _context.YarnMaster.Where(e => e.count == sortmaster.weft_count_2 && e.material_type == sortmaster.weft_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                                if (weftcount2 == null)
                                {
                                    weftcount2 = sortmaster.weft_count_2;
                                }

                                weft2GLM = (Convert.ToDouble(sortmaster.picks_inch_2) / Convert.ToDouble(weftcount2)) * 25.6;
                            }

                            double weft3GLM = 0;
                            if (!string.IsNullOrWhiteSpace(sortmaster.picks_inch_3) && sortmaster.picks_inch_3 != "" && sortmaster.picks_inch_3 != "-" && sortmaster.picks_inch_3 != null)
                            {
                                var weftcount3 = _context.YarnMaster.Where(e => e.count == sortmaster.weft_count_3 && e.material_type == sortmaster.weft_yarn_type_3).Select(e => e.countnew).FirstOrDefault();

                                if (weftcount3 == null)
                                {
                                    weftcount3 = sortmaster.weft_count_3;
                                }

                                weft3GLM = (Convert.ToDouble(sortmaster.picks_inch_3) / Convert.ToDouble(weftcount3)) * 25.6;
                            }

                            var totalweftglm = weft1GLM + weft2GLM + weft3GLM;

                            int allLooms = 0;

                            allLooms = Convert.ToInt32(item.loomcount);

                            try
                            {
                                var newglmgsm = new GLMGSMReport
                                {
                                    sort = item.SortNo,
                                    loom = allLooms,
                                    warpglm1 = Math.Round(warp1GLM, 2), // Round to 2 decimal places
                                    warpglm2 = Math.Round(warp2GLM, 2), // Round to 2 decimal places
                                    totalwarpglm = Math.Round(warp1GLM + warp2GLM, 2), // Round to 2 decimal places
                                    finaltotalwarpglm = Math.Round((warp1GLM + warp2GLM) * allLooms, 2), // Round to 2 decimal places
                                    weftglm1 = Math.Round(weft1GLM, 2), // Round to 2 decimal places
                                    weftglm2 = Math.Round(weft2GLM, 2), // Round to 2 decimal places
                                    weftglm3 = Math.Round(weft3GLM, 2), // Round to 2 decimal places
                                    totalweftglm = Math.Round(weft1GLM + weft2GLM + weft3GLM, 2), // Round to 2 decimal places
                                    finaltotalweftglm = Math.Round((weft1GLM + weft2GLM + weft3GLM) * allLooms, 2) // Round to 2 decimal places
                                };



                                gLMGSMReport.Add(newglmgsm);
                            }
                            catch (Exception ex)
                            {
                                var str = ex.Message.ToString();
                            }
                        }

                    }

                }

            }

            var avgwarpgsm = Math.Round(gLMGSMReport.Sum(e => e.finaltotalwarpglm) / gLMGSMReport.Sum(e => e.loom), 2);
            var avgweftgsm = Math.Round(gLMGSMReport.Sum(e => e.finaltotalweftglm) / gLMGSMReport.Sum(e => e.loom), 2);
            var avggsm = Math.Round((gLMGSMReport.Sum(e => e.finaltotalwarpglm) / gLMGSMReport.Sum(e => e.loom)) + (gLMGSMReport.Sum(e => e.finaltotalweftglm) / gLMGSMReport.Sum(e => e.loom)), 2);
            // Your data retrieval logic goes here, returning JSON

            if (avgwarpgsm == null || double.IsNaN(avgwarpgsm))
            {
                avgwarpgsm = 0;
            }

            if (avgweftgsm == null || double.IsNaN(avgweftgsm))
            {
                avgweftgsm = 0;
            }

            if (avggsm == null || double.IsNaN(avggsm))
            {
                avggsm = 0;
            }

            var data = new
            {
                labels = new[] { "Avg Warp GSM", "Avg Weft GSM", "Avg GSM" },
                series = new[] { avgwarpgsm, avgweftgsm, avggsm }
            };
            return Ok(new
            {
                labels = new[] { "Avg Warp GSM", "Avg Weft GSM", "Avg GSM" },
                series = new[] { avgwarpgsm, avgweftgsm, avggsm }
            });
        }

        [HttpPost("GetAVGCount")]
        public async Task<IActionResult> GetAVGCountAPI([FromBody] AVGDateRequest request)
        {
            LoomProductionModel loomProductionModel = new LoomProductionModel();

            loomProductionModel.sortnolist = _context.SortMaster
                .Select(item => new SelectListItem { Value = item.sort_no, Text = item.sort_no })
                .Distinct()
                .ToList();

            loomProductionModel.loomnolist = _context.LoomMaster
                .Select(item => new SelectListItem { Value = item.loom, Text = item.loom })
                .Distinct()
                .ToList();

            DateTime mfgdt = (DateTime)DateTime.Now.Date.AddDays(-1);


            DateTime previousDay = Convert.ToDateTime(mfgdt);

            var selectedDate = mfgdt;
            var d1 = selectedDate.ToString("yyyy-MM-dd");
            loomProductionModel.mfgdt = selectedDate.ToString("yyyy-MM-dd");


            DateTime startDate = request?.FromDate?.Date.AddDays(-1) ?? DateTime.Now.Date.AddDays(-1);
            DateTime endDate = request?.ToDate?.Date.AddDays(-1) ?? DateTime.Now.Date.AddDays(-1);



            List<LoomProduction> filteredData = _context.LoomProduction
                .Where(joined => joined.productiondate >= startDate && joined.productiondate <= endDate)
                .ToList();

            loomProductionModel.loomProductions = filteredData;




            var groupedProduction = loomProductionModel.loomProductions.GroupBy(item => item.sort)
                                       .Select(group => new
                                       {
                                           SortNo = group.Key,
                                           TotalProductionMtr = group.Sum(item => item.productionmtr)
                                       })
                                       .ToList();




            var avgCounts = new List<AvgCount>();

            foreach (var item in groupedProduction)
            {
                var advice = _context.Advices.Where(e => e.sortno == item.SortNo).FirstOrDefault();

                if (advice != null)
                {
                    var warpcount1 = "0";
                    var warpcount2 = "0";
                    var weftcount1 = "0";
                    var weftcount2 = "0";
                    var weftcount3 = "0";

                    double warp1GLM = 0;
                    try
                    {
                        warpcount1 = _context.YarnMaster.Where(e => e.count == advice.warp_count_1 && e.material_type == advice.warp_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                        if (warpcount1 == null)
                        {
                            warpcount1 = advice.warp_count_1;
                        }

                        warp1GLM = ((Convert.ToDouble(advice.loomepi_1) * Convert.ToDouble(advice.loomreedspace) / 1693 / Convert.ToDouble(warpcount1)) * 1.1) * 1000;
                    }
                    catch (Exception ex)
                    {
                        var str = ex.ToString();
                    }



                    double warp2GLM = 0;
                    if ((!string.IsNullOrWhiteSpace(advice.loomepi_2)) && (advice.loomepi_2 != "") && (advice.loomepi_2 != "-") && (advice.loomepi_2 != null))
                    {
                        warpcount2 = _context.YarnMaster.Where(e => e.count == advice.warp_count_2 && e.material_type == advice.warp_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                        if (warpcount2 == null)
                        {
                            warpcount2 = advice.warp_count_2;
                        }

                        warp2GLM = ((Convert.ToDouble(advice.loomepi_2) * Convert.ToDouble(advice.loomreedspace) / 1693 / Convert.ToDouble(warpcount2)) * 1.1) * 1000;
                    }

                    var totalwarpglm = warp1GLM + warp2GLM;

                    double weft1GLM = 0;
                    try
                    {
                        weftcount1 = _context.YarnMaster.Where(e => e.count == advice.weft_count_1 && e.material_type == advice.weft_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                        if (weftcount1 == null)
                        {
                            weftcount1 = advice.weft_count_1;
                        }

                        weft1GLM = (Convert.ToDouble(advice.loompick_1) * Convert.ToDouble(advice.loomreedspace) / 1693 / Convert.ToDouble(weftcount1)) * 1000;
                    }
                    catch (Exception ex)
                    {
                    }


                    double weft2GLM = 0;
                    if (!string.IsNullOrWhiteSpace(advice.loompick_2) && advice.loompick_2 != "" && advice.loompick_2 != "-" && advice.loompick_2 != null)
                    {
                        weftcount2 = _context.YarnMaster.Where(e => e.count == advice.weft_count_2 && e.material_type == advice.weft_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                        if (weftcount2 == null)
                        {
                            weftcount2 = advice.weft_count_2;
                        }

                        weft2GLM = (Convert.ToDouble(advice.loompick_2) * Convert.ToDouble(advice.loomreedspace) / 1693 / Convert.ToDouble(weftcount2)) * 1000;
                    }

                    double weft3GLM = 0;
                    if (!string.IsNullOrWhiteSpace(advice.loompick_3) && advice.loompick_3 != "" && advice.loompick_3 != "-" && advice.loompick_3 != null)
                    {
                        weftcount3 = _context.YarnMaster.Where(e => e.count == advice.weft_count_3 && e.material_type == advice.weft_yarn_type_3).Select(e => e.countnew).FirstOrDefault();

                        if (weftcount3 == null)
                        {
                            weftcount3 = advice.weft_count_3;
                        }

                        weft3GLM = (Convert.ToDouble(advice.loompick_3) * Convert.ToDouble(advice.loomreedspace) / 1693 / Convert.ToDouble(weftcount3)) * 1000;
                    }




                    try
                    {
                        var newavgcount = new AvgCount
                        {
                            sortno = item.SortNo,
                            totalproduction = item.TotalProductionMtr,
                            warpcount1 = Math.Round(Convert.ToDouble(warpcount1), 2),
                            warp1glm = Math.Round(warp1GLM, 2), // Round to 2 decimal places
                            warpcount2 = Convert.ToDouble(warpcount2),
                            warp2glm = Math.Round(warp2GLM, 2), // Round to 2 decimal places
                            warp1consumption = Math.Round(warp1GLM * item.TotalProductionMtr),
                            warp1total = Math.Round(Convert.ToDouble(warpcount1) * Math.Round(warp1GLM * item.TotalProductionMtr)),
                            warp2consumption = Math.Round(warp2GLM * item.TotalProductionMtr),
                            warp2total = Math.Round(Convert.ToDouble(warpcount2) * Math.Round(warp2GLM * item.TotalProductionMtr)),
                            warptotal = Math.Round(warp1GLM * item.TotalProductionMtr) + Math.Round(warp2GLM * item.TotalProductionMtr),
                            finalwarptotal = Math.Round(Convert.ToDouble(warpcount1) * Math.Round(warp1GLM * item.TotalProductionMtr)) + Math.Round(Convert.ToDouble(warpcount2) * Math.Round(warp2GLM * item.TotalProductionMtr)), // Round to 2 decimal places
                            weftcount1 = Convert.ToDouble(weftcount1),
                            weft1glm = Math.Round(weft1GLM, 2), // Round to 2 decimal places
                            weftcount2 = Convert.ToDouble(weftcount2),
                            weft2glm = Math.Round(weft2GLM, 2), // Round to 2 decimal places
                            weftcount3 = Convert.ToDouble(weftcount3),
                            weft3glm = Math.Round(weft3GLM, 2), // Round to 2 decimal places
                            weft1consumption = Math.Round(weft1GLM * item.TotalProductionMtr),
                            weft1total = Math.Round(Convert.ToDouble(weftcount1) * Math.Round(weft1GLM * item.TotalProductionMtr)),
                            weft2consumption = Math.Round(weft2GLM * item.TotalProductionMtr),
                            weft2total = Math.Round(Convert.ToDouble(weftcount2) * Math.Round(weft2GLM * item.TotalProductionMtr)),
                            weft3consumption = Math.Round(weft3GLM * item.TotalProductionMtr),
                            weft3total = Math.Round(Convert.ToDouble(weftcount3) * Math.Round(weft3GLM * item.TotalProductionMtr)),
                            wefttotal = Math.Round(weft1GLM * item.TotalProductionMtr) + Math.Round(weft2GLM * item.TotalProductionMtr) + Math.Round(weft3GLM * item.TotalProductionMtr),
                            finalwefttotal = Math.Round(Convert.ToDouble(weftcount1) * Math.Round(weft1GLM * item.TotalProductionMtr)) + Math.Round(Convert.ToDouble(weftcount2) * Math.Round(weft2GLM * item.TotalProductionMtr)) + Math.Round(Convert.ToDouble(weftcount3) * Math.Round(weft3GLM * item.TotalProductionMtr)) // Round to 2 decimal places
                        };



                        avgCounts.Add(newavgcount);
                    }
                    catch (Exception ex)
                    {
                        var str = ex.Message.ToString();
                    }






                }
                else
                {
                    var subadvice = _context.SubSort.Where(e => e.sortno == item.SortNo).FirstOrDefault();

                    if (subadvice != null)
                    {
                        var warpcount1 = "0";
                        var warpcount2 = "0";
                        var weftcount1 = "0";
                        var weftcount2 = "0";
                        var weftcount3 = "0";

                        double warp1GLM = 0;
                        try
                        {
                            warpcount1 = _context.YarnMaster.Where(e => e.count == subadvice.warp_count_1 && e.material_type == subadvice.warp_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                            if (warpcount1 == null)
                            {
                                warpcount1 = subadvice.warp_count_1;
                            }

                            warp1GLM = ((Convert.ToDouble(subadvice.loomepi_1) * Convert.ToDouble(subadvice.loomreedspace) / 1693 / Convert.ToDouble(warpcount1)) * 1.1) * 1000;
                        }
                        catch (Exception ex)
                        {
                            var str = ex.ToString();
                        }



                        double warp2GLM = 0;
                        if ((!string.IsNullOrWhiteSpace(subadvice.loomepi_2)) && (subadvice.loomepi_2 != "") && (subadvice.loomepi_2 != "-") && (subadvice.loomepi_2 != null))
                        {
                            warpcount2 = _context.YarnMaster.Where(e => e.count == subadvice.warp_count_2 && e.material_type == subadvice.warp_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                            if (warpcount2 == null)
                            {
                                warpcount2 = subadvice.warp_count_2;
                            }

                            warp2GLM = ((Convert.ToDouble(subadvice.loomepi_2) * Convert.ToDouble(subadvice.loomreedspace) / 1693 / Convert.ToDouble(warpcount2)) * 1.1) * 1000;
                        }

                        var totalwarpglm = warp1GLM + warp2GLM;

                        double weft1GLM = 0;
                        try
                        {
                            weftcount1 = _context.YarnMaster.Where(e => e.count == subadvice.weft_count_1 && e.material_type == subadvice.weft_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                            if (weftcount1 == null)
                            {
                                weftcount1 = subadvice.weft_count_1;
                            }

                            weft1GLM = (Convert.ToDouble(subadvice.loompick_1) * Convert.ToDouble(subadvice.loomreedspace) / 1693 / Convert.ToDouble(weftcount1)) * 1000;
                        }
                        catch (Exception ex)
                        {
                        }


                        double weft2GLM = 0;
                        if (!string.IsNullOrWhiteSpace(subadvice.loompick_2) && subadvice.loompick_2 != "" && subadvice.loompick_2 != "-" && subadvice.loompick_2 != null)
                        {
                            weftcount2 = _context.YarnMaster.Where(e => e.count == subadvice.weft_count_2 && e.material_type == subadvice.weft_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                            if (weftcount2 == null)
                            {
                                weftcount2 = subadvice.weft_count_2;
                            }

                            weft2GLM = (Convert.ToDouble(subadvice.loompick_2) * Convert.ToDouble(subadvice.loomreedspace) / 1693 / Convert.ToDouble(weftcount2)) * 1000;
                        }

                        double weft3GLM = 0;
                        if (!string.IsNullOrWhiteSpace(subadvice.loompick_3) && subadvice.loompick_3 != "" && advice.loompick_3 != "-" && subadvice.loompick_3 != null)
                        {
                            weftcount3 = _context.YarnMaster.Where(e => e.count == subadvice.weft_count_3 && e.material_type == subadvice.weft_yarn_type_3).Select(e => e.countnew).FirstOrDefault();

                            if (weftcount3 == null)
                            {
                                weftcount3 = subadvice.weft_count_3;
                            }

                            weft3GLM = (Convert.ToDouble(subadvice.loompick_3) * Convert.ToDouble(subadvice.loomreedspace) / 1693 / Convert.ToDouble(weftcount3)) * 1000;
                        }



                        try
                        {
                            var newavgcount = new AvgCount
                            {
                                sortno = item.SortNo,
                                totalproduction = item.TotalProductionMtr,
                                warpcount1 = Math.Round(Convert.ToDouble(warpcount1), 2),
                                warp1glm = Math.Round(warp1GLM, 2), // Round to 2 decimal places
                                warpcount2 = Convert.ToDouble(warpcount2),
                                warp2glm = Math.Round(warp2GLM, 2), // Round to 2 decimal places
                                warp1consumption = Math.Round(warp1GLM * item.TotalProductionMtr),
                                warp1total = Math.Round(Convert.ToDouble(warpcount1) * Math.Round(warp1GLM * item.TotalProductionMtr)),
                                warp2consumption = Math.Round(warp2GLM * item.TotalProductionMtr),
                                warp2total = Math.Round(Convert.ToDouble(warpcount2) * Math.Round(warp2GLM * item.TotalProductionMtr)),
                                warptotal = Math.Round(warp1GLM * item.TotalProductionMtr) + Math.Round(warp2GLM * item.TotalProductionMtr),
                                finalwarptotal = Math.Round(Convert.ToDouble(warpcount1) * Math.Round(warp1GLM * item.TotalProductionMtr)) + Math.Round(Convert.ToDouble(warpcount2) * Math.Round(warp2GLM * item.TotalProductionMtr)), // Round to 2 decimal places
                                weftcount1 = Convert.ToDouble(weftcount1),
                                weft1glm = Math.Round(weft1GLM, 2), // Round to 2 decimal places
                                weftcount2 = Convert.ToDouble(weftcount2),
                                weft2glm = Math.Round(weft2GLM, 2), // Round to 2 decimal places
                                weftcount3 = Convert.ToDouble(weftcount3),
                                weft3glm = Math.Round(weft3GLM, 2), // Round to 2 decimal places
                                weft1consumption = Math.Round(weft1GLM * item.TotalProductionMtr),
                                weft1total = Math.Round(Convert.ToDouble(weftcount1) * Math.Round(weft1GLM * item.TotalProductionMtr)),
                                weft2consumption = Math.Round(weft2GLM * item.TotalProductionMtr),
                                weft2total = Math.Round(Convert.ToDouble(weftcount2) * Math.Round(weft2GLM * item.TotalProductionMtr)),
                                weft3consumption = Math.Round(weft3GLM * item.TotalProductionMtr),
                                weft3total = Math.Round(Convert.ToDouble(weftcount3) * Math.Round(weft3GLM * item.TotalProductionMtr)),
                                wefttotal = Math.Round(weft1GLM * item.TotalProductionMtr) + Math.Round(weft2GLM * item.TotalProductionMtr) + Math.Round(weft3GLM * item.TotalProductionMtr),
                                finalwefttotal = Math.Round(Convert.ToDouble(weftcount1) * Math.Round(weft1GLM * item.TotalProductionMtr)) + Math.Round(Convert.ToDouble(weftcount2) * Math.Round(weft2GLM * item.TotalProductionMtr)) + Math.Round(Convert.ToDouble(weftcount3) * Math.Round(weft3GLM * item.TotalProductionMtr)) // Round to 2 decimal places
                            };



                            avgCounts.Add(newavgcount);
                        }
                        catch (Exception ex)
                        {
                            var str = ex.Message.ToString();
                        }


                    }
                    else
                    {
                        var sortmaster = _context.SortMaster.Where(e => e.sort_no == item.SortNo).FirstOrDefault();

                        if (sortmaster != null)
                        {
                            var warpcount1 = "0";
                            var warpcount2 = "0";
                            var weftcount1 = "0";
                            var weftcount2 = "0";
                            var weftcount3 = "0";

                            double warp1GLM = 0;
                            try
                            {
                                warpcount1 = _context.YarnMaster.Where(e => e.count == sortmaster.warp_count_1 && e.material_type == sortmaster.warp_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                                if (warpcount1 == null)
                                {
                                    warpcount1 = sortmaster.warp_count_1;
                                }

                                warp1GLM = ((Convert.ToDouble(sortmaster.ends_inch_1) * Convert.ToDouble(sortmaster.reed_space) / 1693 / Convert.ToDouble(warpcount1)) * 1.1) * 1000;
                            }
                            catch (Exception ex)
                            {
                                var str = ex.ToString();
                            }



                            double warp2GLM = 0;
                            if ((!string.IsNullOrWhiteSpace(sortmaster.ends_inch_2)) && (sortmaster.ends_inch_2 != "") && (sortmaster.ends_inch_2 != "-") && (sortmaster.ends_inch_2 != null))
                            {
                                warpcount2 = _context.YarnMaster.Where(e => e.count == sortmaster.warp_count_2 && e.material_type == sortmaster.warp_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                                if (warpcount2 == null)
                                {
                                    warpcount2 = sortmaster.warp_count_2;
                                }

                                warp2GLM = ((Convert.ToDouble(sortmaster.ends_inch_2) * Convert.ToDouble(sortmaster.reed_space) / 1693 / Convert.ToDouble(warpcount2)) * 1.1) * 1000;
                            }

                            var totalwarpglm = warp1GLM + warp2GLM;

                            double weft1GLM = 0;
                            try
                            {
                                weftcount1 = _context.YarnMaster.Where(e => e.count == sortmaster.weft_count_1 && e.material_type == sortmaster.weft_yarn_type_1).Select(e => e.countnew).FirstOrDefault();

                                if (weftcount1 == null)
                                {
                                    weftcount1 = sortmaster.weft_count_1;
                                }

                                weft1GLM = (Convert.ToDouble(sortmaster.picks_inch_1) * Convert.ToDouble(sortmaster.reed_space) / 1693 / Convert.ToDouble(weftcount1)) * 1000;
                            }
                            catch (Exception ex)
                            {
                            }


                            double weft2GLM = 0;
                            if (!string.IsNullOrWhiteSpace(sortmaster.picks_inch_2) && sortmaster.picks_inch_2 != "" && sortmaster.picks_inch_2 != "-" && sortmaster.picks_inch_2 != null)
                            {
                                weftcount2 = _context.YarnMaster.Where(e => e.count == sortmaster.weft_count_2 && e.material_type == sortmaster.weft_yarn_type_2).Select(e => e.countnew).FirstOrDefault();

                                if (weftcount2 == null)
                                {
                                    weftcount2 = sortmaster.weft_count_2;
                                }

                                weft2GLM = (Convert.ToDouble(sortmaster.picks_inch_2) * Convert.ToDouble(sortmaster.reed_space) / 1693 / Convert.ToDouble(weftcount2)) * 1000;
                            }

                            double weft3GLM = 0;
                            if (!string.IsNullOrWhiteSpace(sortmaster.picks_inch_3) && sortmaster.picks_inch_3 != "" && sortmaster.picks_inch_3 != "-" && sortmaster.picks_inch_3 != null)
                            {
                                weftcount3 = _context.YarnMaster.Where(e => e.count == subadvice.weft_count_3 && e.material_type == subadvice.weft_yarn_type_3).Select(e => e.countnew).FirstOrDefault();

                                if (weftcount3 == null)
                                {
                                    weftcount3 = sortmaster.weft_count_3;
                                }

                                weft3GLM = (Convert.ToDouble(sortmaster.picks_inch_3) * Convert.ToDouble(sortmaster.reed_space) / 1693 / Convert.ToDouble(weftcount3)) * 1000;
                            }



                            try
                            {
                                var newavgcount = new AvgCount
                                {
                                    sortno = item.SortNo,
                                    totalproduction = item.TotalProductionMtr,
                                    warpcount1 = Math.Round(Convert.ToDouble(warpcount1), 2),
                                    warp1glm = Math.Round(warp1GLM, 2), // Round to 2 decimal places
                                    warpcount2 = Convert.ToDouble(warpcount2),
                                    warp2glm = Math.Round(warp2GLM, 2), // Round to 2 decimal places
                                    warp1consumption = Math.Round(warp1GLM * item.TotalProductionMtr),
                                    warp1total = Math.Round(Convert.ToDouble(warpcount1) * Math.Round(warp1GLM * item.TotalProductionMtr)),
                                    warp2consumption = Math.Round(warp2GLM * item.TotalProductionMtr),
                                    warp2total = Math.Round(Convert.ToDouble(warpcount2) * Math.Round(warp2GLM * item.TotalProductionMtr)),
                                    warptotal = Math.Round(warp1GLM * item.TotalProductionMtr) + Math.Round(warp2GLM * item.TotalProductionMtr),
                                    finalwarptotal = Math.Round(Convert.ToDouble(warpcount1) * Math.Round(warp1GLM * item.TotalProductionMtr)) + Math.Round(Convert.ToDouble(warpcount2) * Math.Round(warp2GLM * item.TotalProductionMtr)), // Round to 2 decimal places
                                    weftcount1 = Convert.ToDouble(weftcount1),
                                    weft1glm = Math.Round(weft1GLM, 2), // Round to 2 decimal places
                                    weftcount2 = Convert.ToDouble(weftcount2),
                                    weft2glm = Math.Round(weft2GLM, 2), // Round to 2 decimal places
                                    weftcount3 = Convert.ToDouble(weftcount3),
                                    weft3glm = Math.Round(weft3GLM, 2), // Round to 2 decimal places
                                    weft1consumption = Math.Round(weft1GLM * item.TotalProductionMtr),
                                    weft1total = Math.Round(Convert.ToDouble(weftcount1) * Math.Round(weft1GLM * item.TotalProductionMtr)),
                                    weft2consumption = Math.Round(weft2GLM * item.TotalProductionMtr),
                                    weft2total = Math.Round(Convert.ToDouble(weftcount2) * Math.Round(weft2GLM * item.TotalProductionMtr)),
                                    weft3consumption = Math.Round(weft3GLM * item.TotalProductionMtr),
                                    weft3total = Math.Round(Convert.ToDouble(weftcount3) * Math.Round(weft3GLM * item.TotalProductionMtr)),
                                    wefttotal = Math.Round(weft1GLM * item.TotalProductionMtr) + Math.Round(weft2GLM * item.TotalProductionMtr) + Math.Round(weft3GLM * item.TotalProductionMtr),
                                    finalwefttotal = Math.Round(Convert.ToDouble(weftcount1) * Math.Round(weft1GLM * item.TotalProductionMtr)) + Math.Round(Convert.ToDouble(weftcount2) * Math.Round(weft2GLM * item.TotalProductionMtr)) + Math.Round(Convert.ToDouble(weftcount3) * Math.Round(weft3GLM * item.TotalProductionMtr)) // Round to 2 decimal places
                                };



                                avgCounts.Add(newavgcount);
                            }
                            catch (Exception ex)
                            {
                                var str = ex.Message.ToString();
                            }


                        }
                    }


                }

            }


            var avgwarpgsm = Math.Round(avgCounts.Sum(e => e.finalwarptotal) / avgCounts.Sum(e => e.warptotal), 2);
            var avgweftgsm = Math.Round(avgCounts.Sum(e => e.finalwefttotal) / avgCounts.Sum(e => e.wefttotal), 2);
            var avggsm = Math.Round((avgCounts.Sum(e => e.finalwarptotal) + avgCounts.Sum(e => e.finalwefttotal)) / (avgCounts.Sum(e => e.warptotal) + avgCounts.Sum(e => e.wefttotal)), 2);
            // Your data retrieval logic goes here, returning JSON

            if (avgwarpgsm == null || double.IsNaN(avgwarpgsm))
            {
                avgwarpgsm = 0;
            }

            if (avgweftgsm == null || double.IsNaN(avgweftgsm))
            {
                avgweftgsm = 0;
            }

            if (avggsm == null || double.IsNaN(avggsm))
            {
                avggsm = 0;
            }

            var data = new
            {
                labels = new[] { "Avg Warp Count", "Avg Weft Count", "Avg Count" },
                series = new[] { avgwarpgsm, avgweftgsm, avggsm }
            };

            return Ok(new
            {
                labels = new[] { "Avg Warp Count", "Avg Weft Count", "Avg Count" },
                series = new[] { avgwarpgsm, avgweftgsm, avggsm }
            });
        }


    }

    public class GLMDateRequest
    {
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
    }

    public class GSMDateRequest
    {
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
    }

    public class AVGDateRequest
    {
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
    }

}
