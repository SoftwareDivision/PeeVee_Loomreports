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
        Task<FormulaMaster?> GetEffectiveFormulaAsync(string name, DateTime date);
        double Evaluate(string expression, Dictionary<string, double> parameters);
        Task<double> EvaluateAsync(string formulaName, DateTime date, Dictionary<string, double> parameters);
    }

    public class FormulaService : IFormulaService
    {
        private readonly AppDbContext _context;

        public FormulaService(AppDbContext context)
        {
            _context = context;
        }

        public async Task<FormulaMaster?> GetEffectiveFormulaAsync(string name, DateTime date)
        {
            return await _context.FormulaMaster
                .Where(f => f.Name == name && f.EffectiveFrom.Date <= date.Date)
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
            foreach (var param in parameters)
            {
                // Simple replacement - robust enough for basic formulas
                // Ensure we replace full words to avoid partial matches if possible, 
                // but for now simple replacement is standard for this scope.
                // Better approach: Sort keys by length descending to avoid partial replacement issues.
                
                // Using a placeholder or better parsing would be ideal, but DataTable.Compute 
                // requires a string.
                
                // To avoid replacing "TotalPick" when we have "Pick", we should potentially 
                // use a regex or specific placeholder syntax like [Pick].
                // For this implementation, we will assume parameters are distinct enough or 
                // we can just replace. 
                // A safer way is to iterate and replace.
            }
            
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

        public async Task<double> EvaluateAsync(string formulaName, DateTime date, Dictionary<string, double> parameters)
        {
            var formula = await GetEffectiveFormulaAsync(formulaName, date);
            if (formula == null) return 0;

            return Evaluate(formula.Expression, parameters);
        }
    }
}
