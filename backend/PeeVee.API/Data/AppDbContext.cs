using Microsoft.EntityFrameworkCore;
using PeeVee.API.Models.Domain;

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
        public DbSet<Users> Users { get; set; }
        public DbSet<Roles> Roles { get; set; }
        public DbSet<AppPages> AppPages { get; set; }
        public DbSet<RolePermissions> RolePermissions { get; set; }
        public DbSet<LoomGroups> LoomGroups { get; set; }
        public DbSet<DetentionData> DetentionData { get; set; }
        public DbSet<KnottingGaittingData> KnottingGaittingData { get; set; }
        public DbSet<MachineProductionData> MachineProductionData { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            
            // Unique constraints
            modelBuilder.Entity<LoomMaster>().HasIndex(l => l.LoomNo).IsUnique();
            modelBuilder.Entity<SortMaster>().HasIndex(s => s.SortNo).IsUnique();
            modelBuilder.Entity<ShiftMaster>().HasIndex(s => s.ShiftName).IsUnique();

            // Relationships
            modelBuilder.Entity<Users>()
                .HasOne(u => u.Role)
                .WithMany()
                .HasForeignKey(u => u.RoleId);

            modelBuilder.Entity<RolePermissions>()
                .HasOne(rp => rp.Role)
                .WithMany(r => r.Permissions)
                .HasForeignKey(rp => rp.RoleId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<RolePermissions>()
                .HasOne(rp => rp.AppPage)
                .WithMany()
                .HasForeignKey(rp => rp.AppPageId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}
