using Microsoft.EntityFrameworkCore;
using PeeVee.API.Models.PPC;

namespace PeeVee.API.Data
{
    public class PpcDbContext : DbContext
    {
        public PpcDbContext(DbContextOptions<PpcDbContext> options)
            : base(options) { }

        public DbSet<PpcLoomStatus> LoomStatus { get; set; }
        public DbSet<PpcDailyReport> DailyReport { get; set; }
        public DbSet<PpcReedMaster> ReedMaster { get; set; }
        public DbSet<PpcYarnMaster> YarnMaster { get; set; }
        public DbSet<PpcSortMaster> SortMaster { get; set; }
        public DbSet<PpcAdviceFull> AdvicesFull { get; set; }
        public DbSet<PpcSubSort> SubSort { get; set; }
        public DbSet<PpcRevisedAdvice> RevisedAdvices { get; set; }
        public DbSet<PpcYarnRequirement> YarnRequirements { get; set; }
        public DbSet<PpcWarpProgram> WarpPrograms { get; set; }
        public DbSet<PpcWeftRequirement> WeftRequirements { get; set; }
        public DbSet<PpcLoomProduction> LoomProductions { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // Map to exact table names in PostgreSQL (PascalCase as confirmed by information_schema query)
            modelBuilder.Entity<PpcLoomStatus>().ToTable("LoomStatus");
            modelBuilder.Entity<PpcDailyReport>().ToTable("DailyReport");
            modelBuilder.Entity<PpcReedMaster>().ToTable("ReedMaster");
            modelBuilder.Entity<PpcYarnMaster>().ToTable("YarnMaster");
            modelBuilder.Entity<PpcSortMaster>().ToTable("SortMaster");
            // Explicitly map primary keys (all are 'id')
            modelBuilder.Entity<PpcLoomStatus>().HasKey(e => e.id);
            modelBuilder.Entity<PpcDailyReport>().HasKey(e => e.id);
            modelBuilder.Entity<PpcReedMaster>().HasKey(e => e.id);
            modelBuilder.Entity<PpcYarnMaster>().HasKey(e => e.id);
            modelBuilder.Entity<PpcSortMaster>().HasKey(e => e.id);
            modelBuilder.Entity<PpcAdviceFull>().ToTable("Advices");
            modelBuilder.Entity<PpcSubSort>().ToTable("SubSort");
            modelBuilder.Entity<PpcRevisedAdvice>().ToTable("RevisedAdvices");
            modelBuilder.Entity<PpcYarnRequirement>().ToTable("YarnReqirment");
            modelBuilder.Entity<PpcWarpProgram>().ToTable("WarpProgram");
            modelBuilder.Entity<PpcWeftRequirement>().ToTable("WeftRequirements");
            modelBuilder.Entity<PpcLoomProduction>().ToTable("LoomProduction");
            modelBuilder.Entity<PpcWeftRequirement>().HasKey(e => e.id);
        }
    }
}
