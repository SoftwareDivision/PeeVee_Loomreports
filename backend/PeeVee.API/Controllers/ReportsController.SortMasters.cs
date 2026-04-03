using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;

namespace PeeVee.API.Controllers
{
    public partial class ReportsController
    {
        // GET: api/report/GetAllSortMasters
        [HttpGet("GetAllSortMasters")]
        public async Task<ActionResult<IEnumerable<SortMaster>>> GetAllSortMasters()
        {
            try
            {
                var sortMasters = await _context.SortMaster
                    .OrderBy(s => s.SortNo)
                    .ToListAsync();
                
                return Ok(sortMasters);
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Error fetching Sort Masters: {ex.Message}");
            }
        }
    }
}
