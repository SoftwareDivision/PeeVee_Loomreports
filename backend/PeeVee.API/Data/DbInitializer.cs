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
                    ("Shift Master", "/masters/shift")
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
