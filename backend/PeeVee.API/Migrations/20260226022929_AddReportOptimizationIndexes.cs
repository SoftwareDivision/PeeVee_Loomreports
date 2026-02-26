using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class AddReportOptimizationIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "WvgShed",
                table: "LoomMaster",
                type: "nvarchar(450)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "LoomType",
                table: "LoomMaster",
                type: "nvarchar(450)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "SortNo",
                table: "DailyProduction",
                type: "nvarchar(450)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "ShiftName",
                table: "DailyProduction",
                type: "nvarchar(450)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)");

            migrationBuilder.AlterColumn<string>(
                name: "LoomNo",
                table: "DailyProduction",
                type: "nvarchar(450)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)");

            migrationBuilder.CreateIndex(
                name: "IX_LoomMaster_LoomType",
                table: "LoomMaster",
                column: "LoomType");

            migrationBuilder.CreateIndex(
                name: "IX_LoomMaster_WvgShed",
                table: "LoomMaster",
                column: "WvgShed");

            migrationBuilder.CreateIndex(
                name: "IX_DailyProduction_ProductionDate_LoomNo_ShiftName",
                table: "DailyProduction",
                columns: new[] { "ProductionDate", "LoomNo", "ShiftName" });

            migrationBuilder.CreateIndex(
                name: "IX_DailyProduction_ShiftName",
                table: "DailyProduction",
                column: "ShiftName");

            migrationBuilder.CreateIndex(
                name: "IX_DailyProduction_SortNo",
                table: "DailyProduction",
                column: "SortNo");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_LoomMaster_LoomType",
                table: "LoomMaster");

            migrationBuilder.DropIndex(
                name: "IX_LoomMaster_WvgShed",
                table: "LoomMaster");

            migrationBuilder.DropIndex(
                name: "IX_DailyProduction_ProductionDate_LoomNo_ShiftName",
                table: "DailyProduction");

            migrationBuilder.DropIndex(
                name: "IX_DailyProduction_ShiftName",
                table: "DailyProduction");

            migrationBuilder.DropIndex(
                name: "IX_DailyProduction_SortNo",
                table: "DailyProduction");

            migrationBuilder.AlterColumn<string>(
                name: "WvgShed",
                table: "LoomMaster",
                type: "nvarchar(max)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(450)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "LoomType",
                table: "LoomMaster",
                type: "nvarchar(max)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(450)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "SortNo",
                table: "DailyProduction",
                type: "nvarchar(max)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(450)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "ShiftName",
                table: "DailyProduction",
                type: "nvarchar(max)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(450)");

            migrationBuilder.AlterColumn<string>(
                name: "LoomNo",
                table: "DailyProduction",
                type: "nvarchar(max)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(450)");
        }
    }
}
