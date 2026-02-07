using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using PeeVee.API.Models;

namespace PeeVee.API.Data
{
    public static class DbInitializer
    {
        public static async Task Initialize(AppDbContext context)
        {
            // Ensure database is created
            // await context.Database.EnsureCreatedAsync(); // Using migrations instead

            // 1. Seed Roles
            var adminRole = await context.Roles.FirstOrDefaultAsync(r => r.Name == "Administrator");
            if (adminRole == null)
            {
                adminRole = new Role { Name = "Administrator", Description = "System Administrator" };
                context.Roles.Add(adminRole);
            }

            if (!await context.Roles.AnyAsync(r => r.Name == "Manager"))
            {
                context.Roles.Add(new Role { Name = "Manager", Description = "Production Manager" });
            }

            if (!await context.Roles.AnyAsync(r => r.Name == "Operator"))
            {
                context.Roles.Add(new Role { Name = "Operator", Description = "Machine Operator" });
            }
            
            if (!await context.Roles.AnyAsync(r => r.Name == "Viewer"))
            {
                context.Roles.Add(new Role { Name = "Viewer", Description = "Read-Only Access" });
            }

            await context.SaveChangesAsync();

            // 2. Seed Admin User
            // We need to fetch the admin role again to ensure we have the ID
            adminRole = await context.Roles.FirstOrDefaultAsync(r => r.Name == "Administrator");
            
            if (!await context.Users.AnyAsync(u => u.Email == "admin@peevee.com"))
            {
                var adminUser = new User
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
            }
            
            await context.SaveChangesAsync();


            // 3. Seed App Pages (List from routes.ts)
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
                    context.AppPages.Add(new AppPage { Name = name, Route = route });
                }
            }
            await context.SaveChangesAsync();

            // 4. Assign All Permissions to Admin Role
            var allPages = await context.AppPages.ToListAsync();
            foreach (var page in allPages)
            {
                var existingPerm = await context.RolePermissions
                    .FirstOrDefaultAsync(p => p.RoleId == adminRole.Id && p.AppPageId == page.Id);

                if (existingPerm == null)
                {
                    context.RolePermissions.Add(new RolePermission
                    {
                        RoleId = adminRole.Id,
                        AppPageId = page.Id,
                        CanView = true,
                        CanEdit = true,
                        CanDelete = true
                    });
                }
                else
                {
                    // Ensure admin always has full access if run again
                    existingPerm.CanView = true;
                    existingPerm.CanEdit = true;
                    existingPerm.CanDelete = true;
                }
            }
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
