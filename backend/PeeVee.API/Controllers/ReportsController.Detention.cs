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
            [FromQuery] DateOnly? startDate,
            [FromQuery] DateOnly? endDate)
        {
            var spec = date.HasValue
                ? new DetentionFilterSpecification(date)
                : new DetentionFilterSpecification(null, startDate, endDate);
                
            var result = await _detentionRepo.ListAsync(spec);
            return Ok(result);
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
