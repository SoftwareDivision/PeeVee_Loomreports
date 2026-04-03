using System;
using System.Linq;
using System.Collections.Generic;

class Program
{
    static void Main()
    {
        // 1. Group Name, 2. Number of Looms in Group
        var groups = new (string Name, int Looms)[]
        {
            ("Group 1", 12),
            ("Group 2", 12),
            ("Group 3", 12),
            ("Group 4", 12),
            ("Group 5", 12),
            ("Group 6", 12),
            ("Group 7", 12),
            ("Group 8", 12),
            ("Group 9", 7),
            ("Group 9-JACQ", 5),
            ("Group 10-TRAINING LOOM", 1),
            ("Group 21", 12),
            ("Group 22", 12)
        };

        int totalLooms = groups.Sum(g => g.Looms);
        Console.WriteLine($"Total plant looms: {totalLooms}");

        decimal totalWeightedPoints = 0;

        foreach (var group in groups)
        {
            // The user said: 
            // "In this case also total will be 30 minutes, by add 10+10+10 in group 1"
            // Let's calculate the "Power Failure" points:
            // Group 1 has 10 mins Power Failure.
            // Group 2..22 have 30 mins Power Failure.
            
            decimal rawMins = group.Name == "Group 1" ? 10m : 30m;
            decimal groupPoints = (rawMins * group.Looms) / totalLooms;
            
            totalWeightedPoints += groupPoints;
            Console.WriteLine($"{group.Name} (Looms: {group.Looms}): {rawMins} mins => {groupPoints:F2} points");
        }

        Console.WriteLine($"\nTotal Weighted Points for Power Failure: {totalWeightedPoints:F2}");
        
        var span = TimeSpan.FromMinutes((double)totalWeightedPoints);
        Console.WriteLine($"Formatted: {(int)span.TotalHours:D2}:{span.Minutes:D2}");
    }
}
