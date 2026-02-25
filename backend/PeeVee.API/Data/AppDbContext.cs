using Microsoft.EntityFrameworkCore;
using PeeVee.API.Models.Domain;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using System.Linq;

namespace PeeVee.API.Data
{
    public class AppDbContext : DbContext
    {
        private readonly IHttpContextAccessor? _httpContextAccessor;
        public bool DisableAutoAudit { get; set; } = false;

        public AppDbContext(DbContextOptions<AppDbContext> options, IHttpContextAccessor httpContextAccessor = null) : base(options)
        {
            _httpContextAccessor = httpContextAccessor;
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
                .Property(p => p.Electrical).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.General).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.PowerFailure).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.Compressor).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.LabourShort).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.Other).HasColumnType("decimal(18, 2)");
            modelBuilder.Entity<DetentionData>()
                .Property(p => p.TotalDetention).HasColumnType("decimal(18, 2)");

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
        }

        public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            if (DisableAutoAudit)
            {
                return await base.SaveChangesAsync(cancellationToken);
            }

            var auditEntries = new List<UserLog>();
            
            // Get user context safely
            int? currentUserId = null;
            string? ipAddress = null;
            
            if (_httpContextAccessor?.HttpContext != null)
            {
                var httpContext = _httpContextAccessor.HttpContext;
                ipAddress = httpContext.Connection.RemoteIpAddress?.ToString();
                
                var userIdClaim = httpContext.User.FindFirst(ClaimTypes.NameIdentifier)?.Value 
                                  ?? httpContext.User.FindFirst("nameid")?.Value;
                if (int.TryParse(userIdClaim, out var parsedId))
                {
                    currentUserId = parsedId;
                }
            }

            var entries = ChangeTracker.Entries()
                    .Where(e => e.Entity is not UserLog && e.Entity is not ImportHistory)
                    .Where(e => e.State == EntityState.Added || e.State == EntityState.Modified || e.State == EntityState.Deleted)
                    .ToList();

                foreach (var entry in entries)
                {
                    var entityAlias = entry.Entity.GetType().Name;
                    string action = entry.State switch
                    {
                        EntityState.Added => "Create",
                        EntityState.Modified => "Edit",
                        EntityState.Deleted => "Delete",
                        _ => "Unknown"
                    };

                    string details = "";
                    
                    if (entry.State == EntityState.Added)
                    {
                        var keyValues = GetPrimaryKeys(entry);
                        details = $"Created [{entityAlias}] {keyValues}";
                    }
                    else if (entry.State == EntityState.Deleted)
                    {
                        var keyValues = GetPrimaryKeys(entry);
                        details = $"Deleted [{entityAlias}] {keyValues}";
                    }
                    else if (entry.State == EntityState.Modified)
                    {
                        var changes = new List<string>();
                        var keyValues = GetPrimaryKeys(entry);
                        
                        foreach (var prop in entry.Properties.Where(p => p.IsModified))
                        {
                            var originalValue = prop.OriginalValue?.ToString();
                            var currentValue = prop.CurrentValue?.ToString();
                            
                            // Prevent spam from empty whitespace changes or un-modified values
                            if (originalValue != currentValue)
                            {
                                changes.Add($"[{prop.Metadata.Name}: '{originalValue}' -> '{currentValue}']");
                            }
                        }
                        
                        // If nothing meaningfully changed, skip adding the log explicitly for this entry
                        if (!changes.Any())
                        {
                            continue;
                        }
                        
                        details = $"Updated [{entityAlias}] {keyValues}. Changes: {string.Join(", ", changes)}";
                    }

                    if (!string.IsNullOrEmpty(details))
                    {
                        auditEntries.Add(new UserLog
                        {
                            UserId = currentUserId,
                            Action = action,
                            Details = details,
                            IpAddress = ipAddress ?? string.Empty,
                            Timestamp = DateTime.UtcNow
                        });
                    }
                }

            // Execute actual data save
            var result = await base.SaveChangesAsync(cancellationToken);

            // Add generated logs directly to context directly afterwards bypassing State Manager queue briefly
            if (auditEntries.Any())
            {
                DisableAutoAudit = true; 
                await UserLogs.AddRangeAsync(auditEntries, cancellationToken);
                await base.SaveChangesAsync(cancellationToken);
                DisableAutoAudit = false;
            }

            return result;
        }

        private string GetPrimaryKeys(Microsoft.EntityFrameworkCore.ChangeTracking.EntityEntry entry)
        {
            var keyNames = entry.Metadata.FindPrimaryKey()?.Properties.Select(x => x.Name).ToList();
            if (keyNames == null || !keyNames.Any()) return "";
            
            var keys = keyNames.Select(n => $"{n}={entry.Property(n).CurrentValue}");
            return $"({string.Join(", ", keys)})";
        }
    }
}
