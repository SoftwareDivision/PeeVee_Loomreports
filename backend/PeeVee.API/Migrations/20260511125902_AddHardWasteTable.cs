using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class AddHardWasteTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "HardWasteEntries",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Date = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Category = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    UnitName = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Weight = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_HardWasteEntries", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "IsoNumberMasters",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    IsoNumber = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_IsoNumberMasters", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SortAssignmentSnapshots",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ProductionDate = table.Column<DateOnly>(type: "date", nullable: false),
                    ShiftName = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    LoomNo = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    SortNo = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WarpCount1 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WarpYarnType1 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WarpMaterial1 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WarpBlendPer1 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WarpCount2 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WarpYarnType2 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WarpMaterial2 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WarpBlendPer2 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftCount1 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftYarnType1 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftMaterial1 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftBlendPer1 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftCount2 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftYarnType2 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftMaterial2 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftBlendPer2 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftCount3 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftYarnType3 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftMaterial3 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WeftBlendPer3 = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    EndsInch1 = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    EndsInch2 = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    ReedCount = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    NoOfEndsDent = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    PicksInch1 = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    PicksInch2 = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    PicksInch3 = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    ReedSpace = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Weave = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Direction = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    UnsizedGlm = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    UnsizedGsm = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    HsnCode = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Remarks = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SortAssignmentSnapshots", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_HardWasteEntries_Date",
                table: "HardWasteEntries",
                column: "Date");

            migrationBuilder.CreateIndex(
                name: "IX_HardWasteEntries_Date_UnitName",
                table: "HardWasteEntries",
                columns: new[] { "Date", "UnitName" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SortAssignmentSnapshots_ProductionDate_LoomNo_ShiftName",
                table: "SortAssignmentSnapshots",
                columns: new[] { "ProductionDate", "LoomNo", "ShiftName" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "HardWasteEntries");

            migrationBuilder.DropTable(
                name: "IsoNumberMasters");

            migrationBuilder.DropTable(
                name: "SortAssignmentSnapshots");
        }
    }
}
