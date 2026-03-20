using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using PeeVee.API.Services;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    [PeeVee.API.Attributes.PagePermission("Shift Master")]
    public class ShiftMasterController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IAuditService _audit;

        public ShiftMasterController(AppDbContext context, IAuditService audit)
        {
            _context = context;
            _audit = audit;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<ShiftMaster>>> GetShiftMasters()
        {
            return await _context.ShiftMaster.ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<ShiftMaster>> GetShiftMaster(int id)
        {
            var shiftMaster = await _context.ShiftMaster.FindAsync(id);

            if (shiftMaster == null)
            {
                return NotFound();
            }

            return shiftMaster;
        }

        [HttpPost]
        public async Task<ActionResult<ShiftMaster>> PostShiftMaster(ShiftMaster shiftMaster)
        {
            _context.ShiftMaster.Add(shiftMaster);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Create", $"Created Shift: {shiftMaster.ShiftName}");
            return CreatedAtAction("GetShiftMaster", new { id = shiftMaster.ShiftId }, shiftMaster);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> PutShiftMaster(int id, ShiftMaster shiftMaster)
        {
            if (id != shiftMaster.ShiftId)
            {
                return BadRequest();
            }

            _context.Entry(shiftMaster).State = EntityState.Modified;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!ShiftMasterExists(id))
                {
                    return NotFound();
                }
                else
                {
                    throw;
                }
            }

            await _audit.LogAsync("Edit", $"Updated Shift ID={id}");
            return NoContent();
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteShiftMaster(int id)
        {
            var shiftMaster = await _context.ShiftMaster.FindAsync(id);
            if (shiftMaster == null)
            {
                return NotFound();
            }

            _context.ShiftMaster.Remove(shiftMaster);
            await _context.SaveChangesAsync();

            await _audit.LogAsync("Delete", $"Deleted Shift ID={id}, Name={shiftMaster.ShiftName}");
            return NoContent();
        }

        [HttpPost("bulk")]
        public async Task<ActionResult> PostBulkShiftMasters(List<ShiftMaster> shifts)
        {
            if (shifts == null || !shifts.Any()) return BadRequest("No data");

            try
            {
                var newShifts = new List<ShiftMaster>();
                var existingNames = await _context.ShiftMaster.Select(s => s.ShiftName).ToListAsync();
                var existingSet = new HashSet<string>(existingNames, StringComparer.OrdinalIgnoreCase);

                foreach (var shift in shifts)
                {
                    if (!existingSet.Contains(shift.ShiftName))
                    {
                        shift.ShiftId = 0;
                        newShifts.Add(shift);
                        existingSet.Add(shift.ShiftName);
                    }
                }

                if (newShifts.Any())
                {
                    _context.ShiftMaster.AddRange(newShifts);
                    await _context.SaveChangesAsync();
                }

                if (newShifts.Any())
                    await _audit.LogAsync("Import", $"Bulk imported {newShifts.Count} shifts");
                return Ok(new { count = newShifts.Count, message = $"Imported {newShifts.Count} shifts" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        private bool ShiftMasterExists(int id)
        {
            return _context.ShiftMaster.Any(e => e.ShiftId == id);
        }
    }
}
