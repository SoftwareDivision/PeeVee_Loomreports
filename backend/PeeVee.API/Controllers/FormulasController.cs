using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;
using PeeVee.API.Services;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace PeeVee.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Microsoft.AspNetCore.Authorization.Authorize]
    public class FormulasController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IFormulaService _formulaService;
        private readonly IAuditService _audit;

        public FormulasController(AppDbContext context, IFormulaService formulaService, IAuditService audit)
        {
            _context = context;
            _formulaService = formulaService;
            _audit = audit;
        }

        // GET: api/Formulas
        [HttpGet]
        public async Task<ActionResult<IEnumerable<FormulaMaster>>> GetFormulas()
        {
            // Return all formulas
            return await _context.FormulaMaster
                .OrderBy(f => f.Name)
                .ThenBy(f => f.Scope) // Group by Scope
                .ThenByDescending(f => f.EffectiveFrom)
                .ToListAsync();
        }

        // GET: api/Formulas/{name}
        [HttpGet("{name}")]
        public async Task<ActionResult<IEnumerable<FormulaMaster>>> GetFormulaHistory(string name, [FromQuery] string? scope = null)
        {
            var query = _context.FormulaMaster.Where(f => f.Name == name);
            
            if (!string.IsNullOrEmpty(scope))
            {
                query = query.Where(f => f.Scope == scope);
            }
            // If scope is empty string or "Global", we might want to filter for null/empty scope?
            // For now let frontend handle strict filtering or just show all variations.
            
            return await query
                .OrderBy(f => f.Scope)
                .ThenByDescending(f => f.EffectiveFrom)
                .ToListAsync();
        }
        
        // GET: api/Formulas/debug?name=CalculatedProduction&date=2026-03-10
        // Returns all rows and which one would be selected for the given date (bypasses cache)
        [HttpGet("debug")]
        [Microsoft.AspNetCore.Authorization.AllowAnonymous]
        public async Task<IActionResult> DebugFormula([FromQuery] string name, [FromQuery] DateOnly? date)
        {
            var targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);

            var allRows = await _context.FormulaMaster
                .Where(f => f.Name == name)
                .OrderByDescending(f => f.EffectiveFrom)
                .ThenByDescending(f => f.CreatedAt)
                .ToListAsync();

            // Simulate what GetEffectiveFormulasAsync picks (Global scope)
            var selected = allRows
                .Where(f => f.EffectiveFrom.Date <= targetDate.ToDateTime(TimeOnly.MinValue) && string.IsNullOrEmpty(f.Scope))
                .FirstOrDefault();

            return Ok(new
            {
                QueryDate = targetDate,
                TotalRows = allRows.Count,
                AllRows = allRows.Select(f => new { f.Id, f.Name, f.Expression, f.Scope, EffectiveFrom = f.EffectiveFrom.ToString("yyyy-MM-dd"), f.CreatedAt }),
                SelectedFormula = selected == null ? null : new { selected.Id, selected.Name, selected.Expression, selected.Scope, EffectiveFrom = selected.EffectiveFrom.ToString("yyyy-MM-dd"), selected.CreatedAt }
            });
        }

        // GET: api/Formulas/DistinctNames
        [HttpGet("names")]
        public async Task<ActionResult<IEnumerable<string>>> GetDistinctNames()
        {
            return await _context.FormulaMaster
                .Select(f => f.Name)
                .Distinct()
                .OrderBy(n => n)
                .ToListAsync();
        }

        // GET: api/Formulas/Scopes
        [HttpGet("scopes")]
        public async Task<ActionResult<IEnumerable<string>>> GetDistinctScopes()
        {
            return await _context.FormulaMaster
                .Where(f => !string.IsNullOrEmpty(f.Scope))
                .Select(f => f.Scope!)
                .Distinct()
                .OrderBy(s => s)
                .ToListAsync();
        }

        // POST: api/Formulas
        [HttpPost]
        public async Task<ActionResult<FormulaMaster>> CreateFormula(FormulaMaster formula)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            // Ensure EffectiveFrom is UTC or specific
            formula.EffectiveFrom = formula.EffectiveFrom.Date; // Store as date only usually
            formula.CreatedAt = DateTime.UtcNow;

            _context.FormulaMaster.Add(formula);
            await _context.SaveChangesAsync();

            _formulaService.ClearCache();

            await _audit.LogAsync("Create", $"Created formula '{formula.Name}' (Scope={formula.Scope ?? "Global"})");
            return CreatedAtAction(nameof(GetFormulaHistory), new { name = formula.Name }, formula);
        }

        // POST: api/Formulas/Test
        [HttpPost("test")]
        public ActionResult<object> TestFormula([FromBody] TestFormulaRequest request)
        {
            try
            {
                var result = _formulaService.Evaluate(request.Expression, request.Parameters);
                return Ok(new { Result = result });
            }
            catch (Exception ex)
            {
                return BadRequest($"Evaluation Error: {ex.Message}");
            }
        }
        
        // DELETE: api/Formulas/{id}
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteFormula(int id)
        {
            var formula = await _context.FormulaMaster.FindAsync(id);
            if (formula == null)
            {
                return NotFound();
            }

            _context.FormulaMaster.Remove(formula);
            await _context.SaveChangesAsync();

            _formulaService.ClearCache();

            await _audit.LogAsync("Delete", $"Deleted formula '{formula.Name}' (ID={id})");
            return NoContent();
        }

        // PUT: api/Formulas/bulk
        [HttpPut("bulk")]
        public async Task<IActionResult> BulkUpdateFormulas([FromBody] List<FormulaMaster> updatedFormulas)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            var idsToUpdate = updatedFormulas.Select(f => f.Id).ToList();
            var existingFormulas = await _context.FormulaMaster
                .Where(f => idsToUpdate.Contains(f.Id))
                .ToDictionaryAsync(f => f.Id);

            int updateCount = 0;

            foreach (var updated in updatedFormulas)
            {
                if (existingFormulas.TryGetValue(updated.Id, out var existing))
                {
                    existing.Expression = updated.Expression;
                    existing.EffectiveFrom = updated.EffectiveFrom.Date;
                    existing.Scope = updated.Scope;
                    existing.Description = updated.Description;
                    updateCount++;
                }
            }

            if (updateCount > 0)
            {
                await _context.SaveChangesAsync();
                _formulaService.ClearCache();
                await _audit.LogAsync("Update", $"Bulk updated {updateCount} formulas");
            }

            return Ok(new { Message = $"Successfully updated {updateCount} formulas" });
        }

        // POST: api/Formulas/refresh
        [HttpPost("refresh")]
        public IActionResult RefreshCache()
        {
            _formulaService.ClearCache();
            return Ok(new { Message = "Formula cache cleared successfully" });
        }
    }

    public class TestFormulaRequest
    {
        public string Expression { get; set; } = string.Empty;
        public Dictionary<string, double> Parameters { get; set; } = new();
    }
}
