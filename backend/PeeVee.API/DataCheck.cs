
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Data;
using System;
using System.Linq;
using System.Threading.Tasks;

public class DataCheck
{
    private readonly AppDbContext _context;
    public DataCheck(AppDbContext context) { _context = context; }

    public async Task Run()
    {
        var start = new DateOnly(2026, 3, 1);
        var end = new DateOnly(2026, 3, 23);

        var counts = await _context.DailyProduction
            .Where(p => p.ProductionDate >= start && p.ProductionDate <= end)
            .GroupBy(p => p.ProductionDate)
            .Select(g => new { Date = g.Key, Count = g.Count(), Meters = g.Sum(p => p.ProductionMeters ?? 0) })
            .OrderBy(x => x.Date)
            .ToListAsync();

        Console.WriteLine("| Date | Records | Total Meters |");
        Console.WriteLine("|------|---------|--------------|");
        foreach (var c in counts)
        {
            Console.WriteLine($"| {c.Date} | {c.Count} | {c.Meters:N2} |");
        }
    }
}
