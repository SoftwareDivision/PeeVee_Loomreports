using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class FixLoomNoTypeManual : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
             // Drop Index on LoomMaster.LoomNo if exists
            migrationBuilder.Sql("IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_LoomMaster_LoomNo' AND object_id = OBJECT_ID('LoomMaster')) DROP INDEX IX_LoomMaster_LoomNo ON LoomMaster;");
            
            // Alter LoomMaster.LoomNo to nvarchar(450)
            migrationBuilder.Sql("ALTER TABLE LoomMaster ALTER COLUMN LoomNo nvarchar(450) NOT NULL;");

            // Recreate Unique Index
            migrationBuilder.Sql("CREATE UNIQUE INDEX IX_LoomMaster_LoomNo ON LoomMaster(LoomNo);");

            // Alter DailyProduction.LoomNo to nvarchar(max)
            migrationBuilder.Sql("ALTER TABLE DailyProduction ALTER COLUMN LoomNo nvarchar(max) NOT NULL;");

            // Alter DetentionData.LoomNo to nvarchar(max)
            migrationBuilder.Sql("ALTER TABLE DetentionData ALTER COLUMN LoomNo nvarchar(max) NOT NULL;");

            // Alter KnottingGaittingData.LoomNo to nvarchar(max)
            migrationBuilder.Sql("ALTER TABLE KnottingGaittingData ALTER COLUMN LoomNo nvarchar(max) NOT NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

        }
    }
}
