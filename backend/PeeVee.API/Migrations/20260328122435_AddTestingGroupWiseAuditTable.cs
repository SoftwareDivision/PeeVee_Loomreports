using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class AddTestingGroupWiseAuditTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "TestingGroupWiseReports",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ReportDate = table.Column<DateOnly>(type: "date", nullable: false),
                    Shift = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    GroupName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    TotalLooms = table.Column<int>(type: "int", nullable: false),
                    RunningLooms = table.Column<int>(type: "int", nullable: false),
                    AvgRPM = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    ActualProduction = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    AvgEPI = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    AvgPPI = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CalculatedProduction = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    Efficiency = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TestingGroupWiseReports", x => x.Id);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "TestingGroupWiseReports");
        }
    }
}
