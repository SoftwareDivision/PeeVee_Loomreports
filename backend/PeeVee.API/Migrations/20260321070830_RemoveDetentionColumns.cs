using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class RemoveDetentionColumns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Compressor",
                table: "DetentionData");

            migrationBuilder.DropColumn(
                name: "General",
                table: "DetentionData");

            migrationBuilder.DropColumn(
                name: "LabourShort",
                table: "DetentionData");

            migrationBuilder.DropColumn(
                name: "PowerFailure",
                table: "DetentionData");

            migrationBuilder.DropColumn(
                name: "Shift",
                table: "DetentionData");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "Compressor",
                table: "DetentionData",
                type: "decimal(18,2)",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "General",
                table: "DetentionData",
                type: "decimal(18,2)",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "LabourShort",
                table: "DetentionData",
                type: "decimal(18,2)",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "PowerFailure",
                table: "DetentionData",
                type: "decimal(18,2)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Shift",
                table: "DetentionData",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");
        }
    }
}
