using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    [PeeVee.API.Attributes.PagePermission("Role Management")]
    public class PagesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public PagesController(AppDbContext context)
        {
            _context = context;
        }

        // GET: api/Pages
        [HttpGet]
        public async Task<ActionResult<IEnumerable<AppPages>>> GetPages()
        {
            return await _context.AppPages.ToListAsync();
        }

        // POST: api/Pages/Sync
        [HttpPost("Sync")]
        public async Task<IActionResult> SyncPages(List<AppPages> frontendPages)
        {
            var existingPages = await _context.AppPages.ToListAsync();

            foreach (var page in frontendPages)
            {
                if (!existingPages.Any(p => p.Route == page.Route))
                {
                    _context.AppPages.Add(new AppPages
                    {
                        Name = page.Name,
                        Route = page.Route
                    });
                }
            }

            await _context.SaveChangesAsync();
            return Ok(await _context.AppPages.ToListAsync());
        }
    }
}
