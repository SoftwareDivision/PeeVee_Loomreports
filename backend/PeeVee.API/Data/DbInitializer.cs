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
                    ("Reports Dashboard", "/reports"),
                    ("Monthly Loom Report", "/reports/monthly-loom"),
                    ("Group Wise Report", "/reports/group-wise"),
                    ("E-Shed & Jacquard Report", "/reports/e-shed-jacquard"),
                    ("Knotting & Gaitting Report", "/reports/knotting-gaitting"),
                    ("Machine Wise Report", "/reports/machine-wise"),
                    ("Detention Report", "/reports/detentions"),
                    ("Sort Production Report", "/reports/sort-production"),
                    ("Shift Wise Production Report", "/reports/shift-wise"),
                    ("Average Reports", "/reports/averages"),
                    ("Reed Space Reports", "/reports/reed-space"),
                    ("Summary Reports", "/reports/summary"),
                    ("Import Data", "/import"),
                    ("Loom Master", "/masters/loom"),
                    ("Sort Master", "/masters/sort"),
                    ("Shift Master", "/masters/shift"),
                    ("Formula Master", "/masters/formula"),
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
                        Expression = "TotalMinutes - HandShortage - PowerFailure",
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

            // 6. Seed/Update Shift Master (from Excel Analysis)
            try
            {
                var shifts = new List<ShiftMaster>
                {
                    new ShiftMaster { ShiftName = "A", StartTime = new TimeSpan(7, 30, 0), StartUnit = "AM", EndTime = new TimeSpan(15, 30, 0), EndUnit = "PM" },
                    new ShiftMaster { ShiftName = "B", StartTime = new TimeSpan(15, 30, 0), StartUnit = "PM", EndTime = new TimeSpan(23, 30, 0), EndUnit = "PM" },
                    new ShiftMaster { ShiftName = "C", StartTime = new TimeSpan(23, 30, 0), StartUnit = "PM", EndTime = new TimeSpan(7, 30, 0), EndUnit = "AM" }
                };

                foreach (var s in shifts)
                {
                    var existing = await context.ShiftMaster.FirstOrDefaultAsync(x => x.ShiftName == s.ShiftName);
                    if (existing == null)
                    {
                        context.ShiftMaster.Add(s);
                    }
                    else
                    {
                        // Update existing to match Excel
                        existing.StartTime = s.StartTime;
                        existing.StartUnit = s.StartUnit;
                        existing.EndTime = s.EndTime;
                        existing.EndUnit = s.EndUnit;
                        // existing.BreakDurationMinutes = null; // Property removed
                        // existing.TotalHours = null; // Property removed
                    }
                }
                await context.SaveChangesAsync();
            }
            catch (Exception ex) { Console.WriteLine($"Shift seeding error: {ex.Message}"); }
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
