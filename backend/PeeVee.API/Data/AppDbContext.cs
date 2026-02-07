using Microsoft.EntityFrameworkCore;
using PeeVee.API.Models;

namespace PeeVee.API.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {
        }

        public DbSet<LoomMaster> LoomMaster { get; set; }
        public DbSet<SortMaster> SortMaster { get; set; }
        public DbSet<ShiftMaster> ShiftMaster { get; set; }
        public DbSet<DailyProduction> DailyProduction { get; set; }
        public DbSet<User> Users { get; set; }
        public DbSet<Role> Roles { get; set; }
        public DbSet<AppPage> AppPages { get; set; }
        public DbSet<RolePermission> RolePermissions { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            
            // Unique constraints
            modelBuilder.Entity<LoomMaster>()
                .HasIndex(l => l.LoomNo)
                .IsUnique();

            modelBuilder.Entity<SortMaster>()
                .HasIndex(s => s.SortNo)
                .IsUnique();

            modelBuilder.Entity<ShiftMaster>()
                .HasIndex(s => s.ShiftName)
                .IsUnique();
        }
    }
}
