using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using PeeVee.API.Models.Domain;

namespace PeeVee.API.Services
{
    public interface IFormulaService
    {
        Task<FormulaMaster?> GetEffectiveFormulaAsync(string name, DateTime date, string? scope = null);
        double Evaluate(string expression, Dictionary<string, double> parameters);
        Task<double> EvaluateAsync(string formulaName, DateTime date, Dictionary<string, double> parameters, string? scope = null);
    }

    public class FormulaService : IFormulaService
    {
        private readonly AppDbContext _context;

        public FormulaService(AppDbContext context)
        {
            _context = context;
        }

        public async Task<FormulaMaster?> GetEffectiveFormulaAsync(string name, DateTime date, string? scope = null)
        {
            // 1. Try to find a formula valid for the specific scope
            if (!string.IsNullOrEmpty(scope))
            {
                var scopedFormula = await _context.FormulaMaster
                    .Where(f => f.Name == name && f.EffectiveFrom.Date <= date.Date && f.Scope == scope)
                    .OrderByDescending(f => f.EffectiveFrom)
                    .ThenByDescending(f => f.CreatedAt)
                    .FirstOrDefaultAsync();

                if (scopedFormula != null) return scopedFormula;
            }

            // 2. Fallback to Global Scope (Scope is null or empty)
            return await _context.FormulaMaster
                .Where(f => f.Name == name && f.EffectiveFrom.Date <= date.Date && (string.IsNullOrEmpty(f.Scope)))
                .OrderByDescending(f => f.EffectiveFrom)
                .ThenByDescending(f => f.CreatedAt)
                .FirstOrDefaultAsync();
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

        public async Task<double> EvaluateAsync(string formulaName, DateTime date, Dictionary<string, double> parameters, string? scope = null)
        {
            var formula = await GetEffectiveFormulaAsync(formulaName, date, scope);
            if (formula == null) return 0;

            return Evaluate(formula.Expression, parameters);
        }
    }
}
