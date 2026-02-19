using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class UpdateShiftMaster : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "BreakDurationMinutes",
                table: "ShiftMaster");

            migrationBuilder.DropColumn(
                name: "TotalHours",
                table: "ShiftMaster");

            migrationBuilder.AddColumn<string>(
                name: "EndUnit",
                table: "ShiftMaster",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "StartUnit",
                table: "ShiftMaster",
                type: "nvarchar(max)",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "EndUnit",
                table: "ShiftMaster");

            migrationBuilder.DropColumn(
                name: "StartUnit",
                table: "ShiftMaster");

            migrationBuilder.AddColumn<double>(
                name: "BreakDurationMinutes",
                table: "ShiftMaster",
                type: "float",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "TotalHours",
                table: "ShiftMaster",
                type: "float",
                nullable: true);
        }
    }
}
