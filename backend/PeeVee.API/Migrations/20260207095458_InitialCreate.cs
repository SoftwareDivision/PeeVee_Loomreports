using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "DailyProduction",
                columns: table => new
                {
                    ProductionId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ProductionDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ShiftName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    LoomNo = table.Column<int>(type: "int", nullable: false),
                    SortNo = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    BeamNo = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    RPM = table.Column<int>(type: "int", nullable: true),
                    Efficiency = table.Column<double>(type: "float", nullable: true),
                    RunMinutes = table.Column<double>(type: "float", nullable: true),
                    StopMinutes = table.Column<double>(type: "float", nullable: true),
                    ProductionPick = table.Column<double>(type: "float", nullable: true),
                    ProductionMeters = table.Column<double>(type: "float", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DailyProduction", x => x.ProductionId);
                });

            migrationBuilder.CreateTable(
                name: "LoomMaster",
                columns: table => new
                {
                    LoomId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Section = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    LoomNo = table.Column<int>(type: "int", nullable: false),
                    Description = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Frame = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    LycraAttachment = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    SpecialFeature = table.Column<string>(type: "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LoomMaster", x => x.LoomId);
                });

            migrationBuilder.CreateTable(
                name: "ShiftMaster",
                columns: table => new
                {
                    ShiftId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ShiftName = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    StartTime = table.Column<TimeSpan>(type: "time", nullable: true),
                    EndTime = table.Column<TimeSpan>(type: "time", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ShiftMaster", x => x.ShiftId);
                });

            migrationBuilder.CreateTable(
                name: "SortMaster",
                columns: table => new
                {
                    SortId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    SortNo = table.Column<string>(type: "nvarchar(450)", nullable: false),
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
                    EndsInch1 = table.Column<double>(type: "float", nullable: true),
                    EndsInch2 = table.Column<double>(type: "float", nullable: true),
                    ReedCount = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    NoOfEndsDent = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    PicksInch1 = table.Column<double>(type: "float", nullable: true),
                    PicksInch2 = table.Column<double>(type: "float", nullable: true),
                    PicksInch3 = table.Column<double>(type: "float", nullable: true),
                    ReedSpace = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Weave = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Direction = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    UnsizedGlm = table.Column<double>(type: "float", nullable: true),
                    UnsizedGsm = table.Column<double>(type: "float", nullable: true),
                    HsnCode = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Remarks = table.Column<string>(type: "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SortMaster", x => x.SortId);
                });

            migrationBuilder.CreateIndex(
                name: "IX_LoomMaster_LoomNo",
                table: "LoomMaster",
                column: "LoomNo",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ShiftMaster_ShiftName",
                table: "ShiftMaster",
                column: "ShiftName",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SortMaster_SortNo",
                table: "SortMaster",
                column: "SortNo",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DailyProduction");

            migrationBuilder.DropTable(
                name: "LoomMaster");

            migrationBuilder.DropTable(
                name: "ShiftMaster");

            migrationBuilder.DropTable(
                name: "SortMaster");
        }
    }
}
