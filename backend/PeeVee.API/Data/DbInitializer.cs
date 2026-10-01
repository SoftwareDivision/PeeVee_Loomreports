using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Models.Domain;

namespace PeeVee.API.Data
{
    public static class DbInitializer
    {
        public static async Task Initialize(AppDbContext context)
        {
            // Ensure database is created
            // await context.Database.EnsureCreatedAsync(); // Using migrations instead

            // 0. Ensure IsoNumberMasters table exists (using raw SQL since migrations are problematic on this db state)
            try
            {
                await context.Database.ExecuteSqlRawAsync(@"
                    IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='IsoNumberMasters' and xtype='U')
                    CREATE TABLE [IsoNumberMasters] (
                        [Id] int NOT NULL IDENTITY,
                        [IsoNumber] nvarchar(max) NOT NULL,
                        CONSTRAINT [PK_IsoNumberMasters] PRIMARY KEY ([Id])
                    );
                ");
            }
            catch (Exception ex) { Console.WriteLine($"ISO Number table creation error: {ex.Message}"); }

            // 0.1 Ensure DetentionData table has all required columns (e.g. ReKnotting, Maintenance, ReedChange)
            try
            {
                await context.Database.ExecuteSqlRawAsync(@"
                    IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'DetentionData')
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DetentionData' AND COLUMN_NAME = 'ReKnotting')
                        BEGIN
                            ALTER TABLE [DetentionData] ADD [ReKnotting] DECIMAL(18, 2) NULL;
                        END

                        IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DetentionData' AND COLUMN_NAME = 'Maintenance')
                        BEGIN
                            ALTER TABLE [DetentionData] ADD [Maintenance] DECIMAL(18, 2) NULL;
                        END

                        IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DetentionData' AND COLUMN_NAME = 'ReedChange')
                        BEGIN
                            ALTER TABLE [DetentionData] ADD [ReedChange] DECIMAL(18, 2) NULL;
                        END
                    END
                ");
            }
            catch (Exception ex) { Console.WriteLine($"DetentionData columns check error: {ex.Message}"); }

            // 1. Seed Roles
            try {
                if (!await context.Roles.AnyAsync(r => r.Name == "Administrator"))
                {
                    context.Roles.Add(new Roles { Name = "Administrator", Description = "System Administrator" });
                    await context.SaveChangesAsync();
                }

                if (!await context.Roles.AnyAsync(r => r.Name == "Manager"))
                {
                    context.Roles.Add(new Roles { Name = "Manager", Description = "Production Manager" });
                }

                if (!await context.Roles.AnyAsync(r => r.Name == "Operator"))
                {
                    context.Roles.Add(new Roles { Name = "Operator", Description = "Machine Operator" });
                }
                
                if (!await context.Roles.AnyAsync(r => r.Name == "Viewer"))
                {
                    context.Roles.Add(new Roles { Name = "Viewer", Description = "Read-Only Access" });
                }
                await context.SaveChangesAsync();
            } catch (Exception ex) { Console.WriteLine($"Role seeding error: {ex.Message}"); }

            // 2. Seed Admin User
            try {
                var adminRole = await context.Roles.FirstOrDefaultAsync(r => r.Name == "Administrator");
                if (adminRole != null && !await context.Users.AnyAsync(u => u.Email == "admin@peevee.com"))
                {
                    var adminUser = new Users
                    {
                        Name = "Admin User",
                        Email = "admin@peevee.com",
                        RoleId = adminRole.Id,
                        Status = "Active",
                        PasswordHash = HashPassword("Admin@123"), // Default password
                        CreatedAt = DateTime.UtcNow,
                        LastActive = DateTime.UtcNow
                    };
                    context.Users.Add(adminUser);
                    await context.SaveChangesAsync();
                }
            } catch (Exception ex) { Console.WriteLine($"User seeding error: {ex.Message}"); }

            // 3. Seed App Pages (List from routes.ts)
            try {
                var pages = new List<(string Name, string Route)>
                {
                    ("Dashboard", "/"),
                    ("User Management", "/users"),
                    ("Role Management", "/roles"),
                    ("Profile", "/profile"),
                    ("Settings", "/settings"),
                    ("Reports Dashboard", "/reports"),
                    ("Monthly Loom Report", "/reports/monthly-loom"),
                    ("Group Wise Report", "/reports/group-wise"),
                    ("E-Shed & Jacquard Report", "/reports/e-shed-jacquard"),
                    ("Knotting & Gaitting Report", "/reports/knotting-gaitting"),
                    ("Machine Wise Report", "/reports/machine-wise"),
                    ("Detention Report", "/reports/detentions"),
                    ("Sort Production Report", "/reports/sort-production"),
                    ("Sort Wise Production Report", "/reports/sort-wise-production"),
                    ("Shift-wise RPM Report", "/reports/shift-wise-rpm"),
                    ("Shift Wise Production Report", "/reports/shift-wise"),
                    ("Average Reports", "/reports/averages"),
                    ("Reed Space Reports", "/reports/reed-space"),
                    ("Summary Reports", "/reports/summary"),
                    ("Sort RPM Report", "/reports/sort-rpm"),
                    ("Major Detentions Report", "/reports/major-detentions"),
                    ("Shift Efficiency Report", "/reports/shift-efficiency"),
                    ("Weft Count Wise Report", "/reports/weft-count-wise"),
                    ("Weft Loom Number Report", "/reports/weft-loom-number"),
                    ("Loom Program Report", "/reports/loom-program"),
                    ("Sort Summary Report", "/reports/sort-summary"),
                    ("Loom Type Report", "/reports/loom-type"),
                    ("Weave Wise Report", "/reports/weave-wise"),
                    ("Frame Wise Report", "/reports/frame-wise"),
                    ("AGS Details Report", "/reports/ags-details"),
                    ("Name Selvedge Report", "/reports/name-selvedge"),
                    ("Avg EPI Report", "/reports/avg-epi"),
                    ("Avg PPI Report", "/reports/avg-ppi"),
                    ("Avg Reed Count Report", "/reports/avg-reed-count"),
                    ("Shed-wise Summary Report", "/reports/shed-wise-summary"),
                    ("Import Data", "/import"),
                    ("Loom Master", "/masters/loom"),
                    ("Sort Master", "/masters/sort"),
                    ("Shift Master", "/masters/shift"),
                    ("Formula Master", "/masters/formula"),
                    ("Loom Status", "/masters/loomstatus"),
                    ("User Logs", "/user-logs")
                };
    
                foreach (var (name, route) in pages)
                {
                    if (!await context.AppPages.AnyAsync(p => p.Route == route))
                    {
                        context.AppPages.Add(new AppPages { Name = name, Route = route });
                    }
                }
                await context.SaveChangesAsync();
            } catch (Exception ex) { Console.WriteLine($"Page seeding error: {ex.Message}"); }

            // 4. Assign All Permissions to Admin Role
            try {
                var adminRole = await context.Roles.FirstOrDefaultAsync(r => r.Name == "Administrator");
                if (adminRole != null) {
                    var allPages = await context.AppPages.ToListAsync();
                    foreach (var page in allPages)
                    {
                        var existingPerm = await context.RolePermissions
                            .FirstOrDefaultAsync(p => p.RoleId == adminRole.Id && p.AppPageId == page.Id);
    
                        if (existingPerm == null)
                        {
                            context.RolePermissions.Add(new RolePermissions
                            {
                                RoleId = adminRole.Id,
                                AppPageId = page.Id,
                                CanView = true, CanEdit = true, CanDelete = true
                            });
                        }
                        else
                        {
                            // Ensure admin always has full permissions
                            existingPerm.CanView = true;
                            existingPerm.CanEdit = true;
                            existingPerm.CanDelete = true;
                        }
                    }
                    await context.SaveChangesAsync();
                }
            } catch (Exception ex) { Console.WriteLine($"Permission seeding error: {ex.Message}"); }

            // 5. Seed Formula Master
            try {
                var formulas = new List<FormulaMaster>
                {
                    new FormulaMaster
                    {
                        Name = "TotalPick",
                        Expression = "39.37 * Production * AvgPick",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Calculate Total Pick (Actual Picks) based on meters and average pick",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "TotalMajorDetention",
                        Expression = "TotalMinutes - HandShortage",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Calculate Major Detention Minutes excluding specific allowed detentions",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "CalculatedProduction",
                        Expression = "(60 * 8 * AvgRPM * LoomCount) / (39.37 * (AvgPPI - 1.25))",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Calculate Expected Production in Meters based on RPM, Loom Count, and PPI from SortMaster",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "LossEfficiency",
                        Expression = "(90.0 / 480.0) * Minutes",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Calculate Loss Efficiency based on Minutes (Standard: 90/480 factor)",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "TotalEfficiency",
                        Expression = "Efficiency + LossEfficiency",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Calculate Total Efficiency (Production Eff + Loss Eff)",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "AverageEfficiency",
                        Expression = "Efficiency",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Standard Average Efficiency formula",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "AverageEPI",
                        Expression = "EPI",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Standard Average EPI formula",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "AveragePick",
                        Expression = "PPI",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Standard Average Pick (PPI) formula",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "AverageRPM",
                        Expression = "RPM",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Standard Average RPM formula",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "Efficiency",
                        Expression = "(Production / CalculatedProduction) * 100",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Standard production efficiency calculation",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "AverageGLM",
                        Expression = "GLM",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Standard Average GLM formula",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "AverageGSM",
                        Expression = "GSM",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Standard Average GSM formula",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "AverageCount",
                        Expression = "Count",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Standard Average Count formula",
                        CreatedAt = DateTime.UtcNow
                    },
                    new FormulaMaster
                    {
                        Name = "MajorDetentionCalculation",
                        Expression = "(SumOfMinutes * NumberOfLoomsInGroup) / TotalNumberOfLooms",
                        EffectiveFrom = new DateTime(2000, 1, 1),
                        Description = "Standard major detention group weighted calculation",
                        CreatedAt = DateTime.UtcNow
                    }
                };

                foreach (var f in formulas)
                {
                    if (!await context.FormulaMaster.AnyAsync(existing => existing.Name == f.Name))
                    {
                        context.FormulaMaster.Add(f);
                    }
                }
                await context.SaveChangesAsync();

            } catch (Exception ex) { Console.WriteLine($"Formula seeding error: {ex.Message}"); }

            // 6. Seed Detention Reasons
            try {
                var reasons = new List<DetentionReason>
                {
                    new DetentionReason { ReasonName = "Hand Short(No of Looms Shift)", Sequence = 4, ExcludeFromTotal = true },
                    new DetentionReason { ReasonName = "No. of Power Failuers", Sequence = 5, ExcludeFromTotal = true }
                };

                foreach (var r in reasons)
                {
                    var existing = await context.DetentionReasons.FirstOrDefaultAsync(dr => dr.ReasonName == r.ReasonName);
                    if (existing == null)
                    {
                        context.DetentionReasons.Add(r);
                    }
                    else
                    {
                        // Ensure ExcludeFromTotal is updated if reason already exists
                        existing.ExcludeFromTotal = r.ExcludeFromTotal;
                        existing.Sequence = r.Sequence;
                    }
                }
                await context.SaveChangesAsync();
            } catch (Exception ex) { Console.WriteLine($"Detention reason seeding error: {ex.Message}"); }

            // 7. Seed Machine Production Data for Testing
            try {
                await SeedMachineProductionData(context);
            } catch (Exception ex) { Console.WriteLine($"Machine production seeding error: {ex.Message}"); }

            // Shift Master data is managed via the ShiftMaster CRUD API (/masters/shift).
            // No seed data is inserted here to avoid overwriting user-configured shift records.
        }

        private static async Task SeedMachineProductionData(AppDbContext context)
        {
            if (await context.MachineProductionData.AnyAsync()) return;

            var machines = new[] { "Sizing Machine 1", "Warping Machine 1" };
            var remarks = new[] { "Sizing", "Warping" };
            var data = new List<MachineProductionData>();

            // Seed for first 21 days of March 2026
            for (int day = 1; day <= 21; day++)
            {
                var date = new DateOnly(2026, 3, day);
                for (int m = 0; m < machines.Length; m++)
                {
                    var shiftA = 100 + day + m * 5;
                    var shiftB = 110 + day + m * 5;
                    var shiftC = 120 + day + m * 5;
                    var total = shiftA + shiftB + shiftC;

                    data.Add(new MachineProductionData
                    {
                        Date = date,
                        MachineName = machines[m],
                        ShiftA = shiftA,
                        ShiftB = shiftB,
                        ShiftC = shiftC,
                        TotalProduction = total,
                        Remarks = remarks[m],
                        IsManualEntry = true
                    });
                }
            }

            context.MachineProductionData.AddRange(data);
            await context.SaveChangesAsync();
        }

        // Duplicate the hash logic from AuthController for consistency
        private static string HashPassword(string password)
        {
            using var sha256 = SHA256.Create();
            var hashedBytes = sha256.ComputeHash(Encoding.UTF8.GetBytes(password));
            return Convert.ToBase64String(hashedBytes);
        }
    }
}
