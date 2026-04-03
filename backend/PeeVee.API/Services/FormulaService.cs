using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;

namespace PeeVee.API.Services
{
    public interface IFormulaService
    {
        Task<FormulaMaster?> GetEffectiveFormulaAsync(string name, DateOnly date, string? scope = null);
        Task<Dictionary<string, FormulaMaster?>> GetEffectiveFormulasAsync(IEnumerable<string> names, DateOnly date, string? scope = null);
        double Evaluate(string expression, Dictionary<string, double> parameters);
        Task<double> EvaluateAsync(string formulaName, DateOnly date, Dictionary<string, double> parameters, string? scope = null);
        void ClearCache();
    }

    public class FormulaService : IFormulaService
    {
        private readonly AppDbContext _context;
        private readonly IMemoryCache _cache;
        private static readonly TimeSpan CacheDuration = TimeSpan.FromMinutes(5);

        // A simple version counter — incrementing it effectively invalidates all cached keys
        private static long _cacheVersion = 0;

        public FormulaService(AppDbContext context, IMemoryCache cache)
        {
            _context = context;
            _cache = cache;
        }

        private string MakeKey(string name, DateOnly date, string? scope)
            => $"formula_v{_cacheVersion}_{name}_{date}_{scope ?? "global"}";

        public async Task<FormulaMaster?> GetEffectiveFormulaAsync(string name, DateOnly date, string? scope = null)
        {
            string cacheKey = MakeKey(name, date, scope);

            return await _cache.GetOrCreateAsync(cacheKey, async entry =>
            {
                entry.AbsoluteExpirationRelativeToNow = CacheDuration;

                FormulaMaster? formula = null;

                // 1. Try to find a formula valid for the specific scope
                if (!string.IsNullOrEmpty(scope))
                {
                    formula = await _context.FormulaMaster
                        .Where(f => f.Name == name && f.EffectiveFrom.Date <= date.ToDateTime(TimeOnly.MinValue) && f.Scope == scope)
                        .OrderByDescending(f => f.EffectiveFrom)
                        .ThenByDescending(f => f.CreatedAt)
                        .FirstOrDefaultAsync();
                }

                // 2. Fallback to Global Scope (Scope is null or empty)
                if (formula == null)
                {
                    formula = await _context.FormulaMaster
                        .Where(f => f.Name == name && f.EffectiveFrom.Date <= date.ToDateTime(TimeOnly.MinValue) && string.IsNullOrEmpty(f.Scope))
                        .OrderByDescending(f => f.EffectiveFrom)
                        .ThenByDescending(f => f.CreatedAt)
                        .FirstOrDefaultAsync();
                }

                Console.WriteLine($"[FormulaService] DB FETCH: {name} -> {formula?.Expression ?? "NOT FOUND"} (EffectiveFrom={formula?.EffectiveFrom})");
                return formula;
            });
        }

        public async Task<Dictionary<string, FormulaMaster?>> GetEffectiveFormulasAsync(IEnumerable<string> names, DateOnly date, string? scope = null)
        {
            var result = new Dictionary<string, FormulaMaster?>();
            var missingNames = new List<string>();

            foreach (var name in names.Distinct())
            {
                string cacheKey = MakeKey(name, date, scope);
                if (_cache.TryGetValue(cacheKey, out FormulaMaster? cachedFormula))
                {
                    Console.WriteLine($"[FormulaService] CACHE HIT: {name} -> {cachedFormula?.Expression}");
                    result[name] = cachedFormula;
                }
                else
                {
                    missingNames.Add(name);
                }
            }

            if (missingNames.Any())
            {
                var query = _context.FormulaMaster
                    .Where(f => missingNames.Contains(f.Name) && f.EffectiveFrom.Date <= date.ToDateTime(TimeOnly.MinValue));

                if (!string.IsNullOrEmpty(scope))
                    query = query.Where(f => f.Scope == scope || string.IsNullOrEmpty(f.Scope));
                else
                    query = query.Where(f => string.IsNullOrEmpty(f.Scope));

                var fetchedFormulas = await query.ToListAsync();

                foreach (var name in missingNames)
                {
                    var bestFormula = fetchedFormulas
                        .Where(f => f.Name == name)
                        .OrderByDescending(f => !string.IsNullOrEmpty(f.Scope))
                        .ThenByDescending(f => f.EffectiveFrom)
                        .ThenByDescending(f => f.CreatedAt)
                        .FirstOrDefault();

                    result[name] = bestFormula;
                    Console.WriteLine($"[FormulaService] DB FETCH: {name} -> {bestFormula?.Expression ?? "NOT FOUND"} (EffectiveFrom={bestFormula?.EffectiveFrom})");

                    string cacheKey = MakeKey(name, date, scope);
                    _cache.Set(cacheKey, bestFormula, new MemoryCacheEntryOptions
                    {
                        AbsoluteExpirationRelativeToNow = CacheDuration
                    });
                }
            }

            return result;
        }

        public double Evaluate(string expression, Dictionary<string, double> parameters)
        {
            if (string.IsNullOrWhiteSpace(expression)) return 0;

            // Simple expression evaluation using DataTable
            // Replace parameters with values
            string evalExpression = expression;
            
            // Re-approach: Sort keys by length to prevent substring replacement issues
            var sortedParams = parameters.OrderByDescending(p => p.Key.Length);
            foreach (var param in sortedParams)
            {
                 evalExpression = evalExpression.Replace(param.Key, param.Value.ToString(System.Globalization.CultureInfo.InvariantCulture));
            }

            try
            {
                var table = new DataTable();
                var result = table.Compute(evalExpression, string.Empty);
                return Convert.ToDouble(result);
            }
            catch (Exception ex)
            {
                // Fallback or log? For now, return 0 on error and maybe log (if logger available)
                Console.WriteLine($"Error evaluating formula '{expression}': {ex.Message}");
                return 0;
            }
        }

        public async Task<double> EvaluateAsync(string formulaName, DateOnly date, Dictionary<string, double> parameters, string? scope = null)
        {
            var formula = await GetEffectiveFormulaAsync(formulaName, date, scope);
            if (formula == null) return 0;

            return Evaluate(formula.Expression, parameters);
        }

        public void ClearCache()
        {
            // Bump version — all old cache keys are now effectively stale
            System.Threading.Interlocked.Increment(ref _cacheVersion);
            Console.WriteLine($"[FormulaService] Cache cleared. New version: {_cacheVersion}");
        }
    }
}
