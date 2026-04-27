using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;

namespace PeeVee.API.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class IsoNumberMastersController : ControllerBase
    {
        private readonly AppDbContext _context;

        public IsoNumberMastersController(AppDbContext context)
        {
            _context = context;
        }

        // GET: api/IsoNumberMasters
        [HttpGet]
        public async Task<ActionResult<IEnumerable<IsoNumberMaster>>> GetIsoNumberMasters()
        {
            return await _context.IsoNumberMasters.ToListAsync();
        }

        // GET: api/IsoNumberMasters/5
        [HttpGet("{id}")]
        public async Task<ActionResult<IsoNumberMaster>> GetIsoNumberMaster(int id)
        {
            var isoNumberMaster = await _context.IsoNumberMasters.FindAsync(id);

            if (isoNumberMaster == null)
            {
                return NotFound();
            }

            return isoNumberMaster;
        }

        // POST: api/IsoNumberMasters
        [HttpPost]
        public async Task<ActionResult<IsoNumberMaster>> PostIsoNumberMaster(IsoNumberMaster isoNumberMaster)
        {
            _context.IsoNumberMasters.Add(isoNumberMaster);
            await _context.SaveChangesAsync();

            return CreatedAtAction("GetIsoNumberMaster", new { id = isoNumberMaster.Id }, isoNumberMaster);
        }

        // PUT: api/IsoNumberMasters/5
        [HttpPut("{id}")]
        public async Task<IActionResult> PutIsoNumberMaster(int id, IsoNumberMaster isoNumberMaster)
        {
            if (id != isoNumberMaster.Id)
            {
                return BadRequest();
            }

            _context.Entry(isoNumberMaster).State = EntityState.Modified;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!IsoNumberMasterExists(id))
                {
                    return NotFound();
                }
                else
                {
                    throw;
                }
            }

            return NoContent();
        }

        // DELETE: api/IsoNumberMasters/5
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteIsoNumberMaster(int id)
        {
            var isoNumberMaster = await _context.IsoNumberMasters.FindAsync(id);
            if (isoNumberMaster == null)
            {
                return NotFound();
            }

            _context.IsoNumberMasters.Remove(isoNumberMaster);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        private bool IsoNumberMasterExists(int id)
        {
            return _context.IsoNumberMasters.Any(e => e.Id == id);
        }
    }
}
