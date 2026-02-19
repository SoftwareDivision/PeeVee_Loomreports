using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class FixAllLoomMasterDataTypes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Alter NoOfFrames to nvarchar(max)
            migrationBuilder.Sql("ALTER TABLE LoomMaster ALTER COLUMN NoOfFrames nvarchar(max) NULL;");

            // Alter LoomWidth to nvarchar(max)
            migrationBuilder.Sql("ALTER TABLE LoomMaster ALTER COLUMN LoomWidth nvarchar(max) NULL;");

            // Alter Ags to nvarchar(max)
            migrationBuilder.Sql("ALTER TABLE LoomMaster ALTER COLUMN Ags nvarchar(max) NULL;");

            // Alter LoomType to nvarchar(max)
            migrationBuilder.Sql("ALTER TABLE LoomMaster ALTER COLUMN LoomType nvarchar(max) NULL;");

            // Alter WvgShed to nvarchar(max)
            migrationBuilder.Sql("ALTER TABLE LoomMaster ALTER COLUMN WvgShed nvarchar(max) NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

        }
    }
}
