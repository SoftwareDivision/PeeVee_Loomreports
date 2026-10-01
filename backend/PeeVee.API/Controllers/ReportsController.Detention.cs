using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Models.Domain;
using PeeVee.API.Specifications;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace PeeVee.API.Controllers
{
    public partial class ReportsController : ControllerBase
    {
        // ─────────────────────────────────────────────
        //  5. Detention Report
        //  Source: DetentionData Table
        // ─────────────────────────────────────────────
        [HttpGet("detentions")]
        [PeeVee.API.Attributes.PagePermission("Detention Report")]
        public async Task<ActionResult<IEnumerable<DetentionData>>> GetDetentionReport(
            [FromQuery] DateOnly? date,
            [FromQuery] string? shift = null,
            [FromQuery] DateOnly? startDate = null,
            [FromQuery] DateOnly? endDate = null,
            [FromQuery] string? groupIds = null)
        {
            var spec = date.HasValue
                ? new DetentionFilterSpecification(date, shift)
                : new DetentionFilterSpecification(null, shift, startDate, endDate);
                
            var detentions = await _detentionRepo.ListAsync(spec);

            var kgSpec = date.HasValue
                ? new KnottingGaittingFilterSpecification(date, shift)
                : new KnottingGaittingFilterSpecification(null, shift, startDate, endDate);

            var kgData = await _knottingRepo.ListAsync(kgSpec);

            // Map KnottingGaittingData to DetentionData
            var mappedKg = kgData.Select(kg => {
                var cat = (kg.Category ?? "").Trim();
                bool isReKnotting = cat.Contains("Re-Knot", StringComparison.OrdinalIgnoreCase) 
                                 || cat.Contains("ReKnot", StringComparison.OrdinalIgnoreCase) 
                                 || cat.Contains("Re-Ktg", StringComparison.OrdinalIgnoreCase)
                                 || cat.Contains("ReKtg", StringComparison.OrdinalIgnoreCase);

                var res = new DetentionData {
                    Date = kg.Date,
                    Shift = kg.Shift ?? "All",
                    LoomNo = kg.LoomNo,
                    ReKnotting = isReKnotting ? kg.TimeHours * 60 : 0,
                    BeamKnotting = (!isReKnotting && (cat.Equals("Knotting", StringComparison.OrdinalIgnoreCase) || cat.Contains("Ktg", StringComparison.OrdinalIgnoreCase))) ? kg.TimeHours * 60 : 0,
                    BeamGaitting = (cat.Equals("Gatting", StringComparison.OrdinalIgnoreCase) || cat.Equals("Gaitting", StringComparison.OrdinalIgnoreCase) || cat.Contains("Gtg", StringComparison.OrdinalIgnoreCase)) ? kg.TimeHours * 60 : 0,
                    ReedChange = (cat.Contains("Reed", StringComparison.OrdinalIgnoreCase)) ? kg.TimeHours * 60 : 0,
                    Electrical = (cat.Contains("Ele", StringComparison.OrdinalIgnoreCase)) ? kg.TimeHours * 60 : 0,
                    Maintenance = (cat.Contains("Maint", StringComparison.OrdinalIgnoreCase)) ? kg.TimeHours * 60 : 0,
                    Remarks = kg.Remarks,
                    IsManualEntry = true
                };
                res.Other = (!isReKnotting && !new[] { "Knotting", "Ktg", "Gatting", "Gaitting", "Gtg", "Reed", "Ele", "Maint" }.Any(s => cat.Contains(s, StringComparison.OrdinalIgnoreCase))) ? kg.TimeHours * 60 : 0;
                return res;
            });

            // Merge and group by LoomNo, Date, Shift
            var combined = detentions.Concat(mappedKg)
                .GroupBy(d => new { d.Date, d.Shift, d.LoomNo })
                .Select(g => {
                    var res = new DetentionData {
                        Date = g.Key.Date,
                        Shift = g.Key.Shift,
                        LoomNo = g.Key.LoomNo,
                        BeamKnotting = g.Sum(x => x.BeamKnotting ?? 0),
                        BeamGaitting = g.Sum(x => x.BeamGaitting ?? 0),
                        ReedChange = g.Sum(x => x.ReedChange ?? 0),
                        Electrical = g.Sum(x => x.Electrical ?? 0),
                        Maintenance = g.Sum(x => x.Maintenance ?? 0),
                        ReKnotting = g.Sum(x => x.ReKnotting ?? 0),
                        Other = g.Sum(x => x.Other ?? 0),
                        Remarks = string.Join("; ", g.Where(x => !string.IsNullOrEmpty(x.Remarks)).Select(x => x.Remarks).Distinct()),
                        IsManualEntry = g.Any(x => x.IsManualEntry)
                    };
                    res.TotalDetention = (res.BeamKnotting ?? 0) + (res.BeamGaitting ?? 0) + (res.ReedChange ?? 0) + 
                                         (res.Electrical ?? 0) + (res.Maintenance ?? 0) + (res.ReKnotting ?? 0) + (res.Other ?? 0);
                    return res;
                })
                .OrderBy(d => d.Date)
                .ThenBy(d => int.TryParse(d.LoomNo, out int n) ? n : 999999)
                .ToList();

            if (!string.IsNullOrEmpty(groupIds))
            {
                var groupIdsList = groupIds.Split(',').Select(int.Parse).ToList();
                var groups = await _context.LoomGroups
                    .Where(g => groupIdsList.Contains(g.GroupId))
                    .ToListAsync();
                var allFilteredLoomNos = groups
                    .SelectMany(g => ParseLoomRanges(g.LoomRanges))
                    .Select(n => n.ToString())
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);

                combined = combined.Where(d => allFilteredLoomNos.Contains(d.LoomNo)).ToList();
            }

            return Ok(combined);
        }

        // ─────────────────────────────────────────────
        //  POST Endpoints for Manual Entry
        // ─────────────────────────────────────────────
        [HttpGet("major-detentions")]
        [PeeVee.API.Attributes.PagePermission("Group Wise Report")]
        public async Task<ActionResult<IEnumerable<MajorDetentionEntry>>> GetMajorDetentions(
            [FromQuery] DateOnly date,
            [FromQuery] string? shift = null)
        {
            var query = _context.MajorDetentionEntries
                .Include(d => d.Reason)
                .Where(d => d.Date == date);

            if (!string.IsNullOrEmpty(shift))
            {
                query = query.Where(d => d.Shift == shift);
            }

            var data = await query.ToListAsync();
            return Ok(data);
        }
    }
}
