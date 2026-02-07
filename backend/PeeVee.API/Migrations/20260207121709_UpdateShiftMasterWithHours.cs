using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class UpdateShiftMasterWithHours : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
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

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "BreakDurationMinutes",
                table: "ShiftMaster");

            migrationBuilder.DropColumn(
                name: "TotalHours",
                table: "ShiftMaster");
        }
    }
}
