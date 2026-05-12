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
        public DbSet<FormulaMaster> FormulaMaster { get; set; }
        public DbSet<DetentionReason> DetentionReasons { get; set; }
        public DbSet<MajorDetentionEntry> MajorDetentionEntries { get; set; }
        public DbSet<UserLog> UserLogs { get; set; }
        public DbSet<ReportAdditionalInfo> ReportAdditionalInfo { get; set; }
        public DbSet<ImportHistory> ImportHistories { get; set; }
        public DbSet<LoomStatus> LoomStatus { get; set; }
        public DbSet<TestingGroupWiseReport> TestingGroupWiseReports { get; set; }
        public DbSet<IsoNumberMaster> IsoNumberMasters { get; set; }
        public DbSet<SortAssignmentSnapshot> SortAssignmentSnapshots { get; set; }
        public DbSet<HardWasteEntry> HardWasteEntries { get; set; }



        protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
        {
            configurationBuilder.Properties<decimal>().HavePrecision(18, 2);
            configurationBuilder.Properties<decimal?>().HavePrecision(18, 2);
        }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            
            // Unique constraints
            modelBuilder.Entity<LoomMaster>().HasIndex(l => l.LoomNo).IsUnique();
            modelBuilder.Entity<SortMaster>().HasIndex(s => s.SortNo).IsUnique();
            modelBuilder.Entity<ShiftMaster>().HasIndex(s => s.ShiftName).IsUnique();

            // Performance Indexes for Reports
            modelBuilder.Entity<DailyProduction>().HasIndex(p => new { p.ProductionDate, p.LoomNo, p.ShiftName });
            modelBuilder.Entity<DailyProduction>().HasIndex(p => p.SortNo);
            modelBuilder.Entity<DailyProduction>().HasIndex(p => p.ShiftName);
            
            modelBuilder.Entity<LoomMaster>().HasIndex(l => l.LoomType);
            modelBuilder.Entity<LoomMaster>().HasIndex(l => l.WvgShed);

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

            // Decimal Precision Configuration
            modelBuilder.Entity<KnottingGaittingData>()
                .Property(p => p.TimeHours).HasColumnType("decimal(18, 2)");

            modelBuilder.Entity<MachineProductionData>()
                .Property(p => p.ShiftA).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<MachineProductionData>()
                .Property(p => p.ShiftB).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<MachineProductionData>()
                .Property(p => p.ShiftC).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<MachineProductionData>()
                .Property(p => p.TotalProduction).HasColumnType("decimal(18, 2)");

            modelBuilder.Entity<DetentionData>()
                .Property(p => p.BeamKnotting).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.BeamGaitting).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.ReedChange).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.Electrical).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.Maintenance).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.Other).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.TotalDetention).HasColumnType("decimal(18, 2)");

            modelBuilder.Entity<TestingGroupWiseReport>(entity => {
                entity.Property(p => p.AvgRPM).HasColumnType("decimal(18, 2)");
                entity.Property(p => p.ActualProduction).HasColumnType("decimal(18, 2)");
                entity.Property(p => p.AvgEPI).HasColumnType("decimal(18, 2)");
                entity.Property(p => p.AvgPPI).HasColumnType("decimal(18, 2)");
                entity.Property(p => p.CalculatedProduction).HasColumnType("decimal(18, 2)");
                entity.Property(p => p.Efficiency).HasColumnType("decimal(18, 2)");
            });


            // UserLog configuration
            modelBuilder.Entity<UserLog>()
                .HasOne(ul => ul.User)
                .WithMany()
                .HasForeignKey(ul => ul.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<UserLog>()
                .HasIndex(ul => ul.UserId);

            modelBuilder.Entity<UserLog>()
                .HasIndex(ul => ul.Timestamp);

            // LoomStatus relationships and indexes
            modelBuilder.Entity<LoomStatus>()
                .HasOne(ls => ls.LoomMaster)
                .WithMany()
                .HasForeignKey(ls => ls.LoomNo)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<LoomStatus>()
                .HasOne(ls => ls.SortMaster)
                .WithMany()
                .HasForeignKey(ls => ls.SortNo)
                .HasPrincipalKey(sm => sm.SortNo)
                .OnDelete(DeleteBehavior.Restrict);

            // Unique index per loom per date
            modelBuilder.Entity<LoomStatus>()
                .HasIndex(ls => new { ls.ProductionDate, ls.LoomNo })
                .IsUnique();

            // Performance indexes
            modelBuilder.Entity<LoomStatus>()
                .HasIndex(ls => ls.ProductionDate);
            modelBuilder.Entity<LoomStatus>()
                .HasIndex(ls => ls.LoomNo);
            modelBuilder.Entity<LoomStatus>()
                .HasIndex(ls => ls.SortNo);

            // SortAssignmentSnapshot unique index per loom per shift per date
            modelBuilder.Entity<SortAssignmentSnapshot>()
                .HasIndex(s => new { s.ProductionDate, s.LoomNo, s.ShiftName })
                .IsUnique();

            // HardWasteEntry indexes
            modelBuilder.Entity<HardWasteEntry>().HasIndex(h => h.Date);
            modelBuilder.Entity<HardWasteEntry>().HasIndex(h => new { h.Date, h.UnitName }).IsUnique();

            // Global UTC conversion for all DateTime properties
            var dateTimeConverter = new Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime, DateTime>(
                v => v.ToUniversalTime(),
                v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

            var nullableDateTimeConverter = new Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime?, DateTime?>(
                v => v.HasValue ? v.Value.ToUniversalTime() : v,
                v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v);

            foreach (var entityType in modelBuilder.Model.GetEntityTypes())
            {
                foreach (var property in entityType.GetProperties())
                {
                    if (property.ClrType == typeof(DateTime))
                    {
                        property.SetValueConverter(dateTimeConverter);
                    }
                    else if (property.ClrType == typeof(DateTime?))
                    {
                        property.SetValueConverter(nullableDateTimeConverter);
                    }
                }
            }
        }
    }
}
