using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Models;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class PagesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public PagesController(AppDbContext context)
        {
            _context = context;
        }

        // GET: api/Pages
        [HttpGet]
        public async Task<ActionResult<IEnumerable<AppPage>>> GetPages()
        {
            return await _context.AppPages.ToListAsync();
        }

        // POST: api/Pages/Sync
        [HttpPost("Sync")]
        public async Task<IActionResult> SyncPages(List<AppPage> frontendPages)
        {
            var existingPages = await _context.AppPages.ToListAsync();

            foreach (var page in frontendPages)
            {
                if (!existingPages.Any(p => p.Route == page.Route))
                {
                    _context.AppPages.Add(new AppPage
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
