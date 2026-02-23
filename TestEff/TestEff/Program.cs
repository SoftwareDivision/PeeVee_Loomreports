using System;
using System.IO;
using System.Linq;
using Microsoft.Data.SqlClient;

class Program
{
    static void Main()
    {
        string connStr = "Server=SOFTLAP-2;Database=PeeVeeReports;User Id=sa;Password=system;Encrypt=False;TrustServerCertificate=True;";
        using var connection = new SqlConnection(connStr);
        connection.Open();

        var cmdRange = connection.CreateCommand();
        cmdRange.CommandText = "SELECT LoomRanges FROM LoomGroups WHERE GroupId = 1";
        string loomRanges = cmdRange.ExecuteScalar() as string;
        
        var ranges = loomRanges.Split(new[] { ',', '&' }, StringSplitOptions.RemoveEmptyEntries);
        var loomList = new System.Collections.Generic.List<string>();
        foreach (var range in ranges)
        {
            var parts = range.Trim().Split('-');
            if (parts.Length == 2 && int.TryParse(parts[0], out int start) && int.TryParse(parts[1], out int end))
                for (int i = start; i <= end; i++) loomList.Add(i.ToString());
            else 
                loomList.Add(range.Trim());
        }
        string inClause = string.Join(",", loomList.Select(l => $"'{l}'"));

        var cmd = connection.CreateCommand();
        cmd.CommandText = $@"
            SELECT 
                d.LoomNo, d.ProductionMeters, d.RPM, d.SortNo, 
                COALESCE(s.PicksInch1, 0) + COALESCE(s.PicksInch2, 0) + COALESCE(s.PicksInch3, 0) as PPI
            FROM DailyProduction d
            LEFT JOIN SortMaster s ON d.SortNo = s.SortNo
            WHERE CAST(d.ProductionDate as DATE) = '2026-02-01'
              AND d.ShiftName = 'A'
              AND d.ProductionMeters > 0
              AND d.LoomNo IN ({inClause})
        ";
        
        double totalActual = 0;
        int loomCount = 0;
        double sumRpm = 0;
        double sumPpi = 0;
        double totalCalcProdPerLoom = 0;
        
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            double act = Convert.ToDouble(reader["ProductionMeters"]);
            double rpm = reader["RPM"] != DBNull.Value ? Convert.ToDouble(reader["RPM"]) : 0;
            double ppi = reader["PPI"] != DBNull.Value ? Convert.ToDouble(reader["PPI"]) : 0;
            
            totalActual += act;
            sumRpm += rpm;
            sumPpi += ppi;
            
            if (rpm > 0 && ppi > 1.25) {
                totalCalcProdPerLoom += (60.0 * 8.0 * rpm * 1) / (39.37 * (ppi - 1.25));
            }
            loomCount++;
        }
        
        if (loomCount > 0)
        {
            double avgRpm = Math.Round(sumRpm / loomCount, 2);
            double avgPpi = Math.Round(sumPpi / loomCount, 2);
            
            Console.WriteLine($"\n--- AVERAGES ---");
            Console.WriteLine($"LoomCount: {loomCount}");
            Console.WriteLine($"AvgRPM: {avgRpm}");
            Console.WriteLine($"AvgPPI: {avgPpi}");
            Console.WriteLine($"Total Actual: {totalActual}");
            
            double calcProd = (60.0 * 8.0 * avgRpm * loomCount) / (39.37 * (avgPpi - 1.25));
            double efficiency = calcProd > 0 ? (totalActual / calcProd) * 100 : 0;
            
            Console.WriteLine($"CalcProd (Avg Method): {calcProd}");
            Console.WriteLine($"Efficiency (Avg Method): {efficiency}");
            
            double efficiencyPerLoom = totalCalcProdPerLoom > 0 ? (totalActual / totalCalcProdPerLoom) * 100 : 0;
            Console.WriteLine($"CalcProd (Per Loom Sum): {totalCalcProdPerLoom}");
            Console.WriteLine($"Efficiency (Per Loom Sum): {efficiencyPerLoom}");
        }
    }
}
