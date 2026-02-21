using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class AddReportAdditionalInfo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "DisplayType",
                table: "DetentionReasons",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "ExcludeFromTotal",
                table: "DetentionReasons",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "ReportAdditionalInfo",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Date = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Shift = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    Remarks = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    PlantUnitToday = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    PlantUnitUpToDate = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ReportAdditionalInfo", x => x.Id);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ReportAdditionalInfo");

            migrationBuilder.DropColumn(
                name: "DisplayType",
                table: "DetentionReasons");

            migrationBuilder.DropColumn(
                name: "ExcludeFromTotal",
                table: "DetentionReasons");
        }
    }
}
