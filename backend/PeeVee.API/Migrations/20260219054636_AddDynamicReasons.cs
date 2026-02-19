using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class AddDynamicReasons : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Clear existing data to avoid FK conflicts and schema mismatch
            migrationBuilder.Sql("DELETE FROM MajorDetention");

            migrationBuilder.DropColumn(
                name: "Compressor",
                table: "MajorDetention");

            migrationBuilder.DropColumn(
                name: "LabourShort",
                table: "MajorDetention");

            migrationBuilder.DropColumn(
                name: "Other",
                table: "MajorDetention");

            migrationBuilder.RenameColumn(
                name: "PowerFailure",
                table: "MajorDetention",
                newName: "Minutes");

            migrationBuilder.CreateTable(
                name: "DetentionReasons",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ReasonName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DetentionReasons", x => x.Id);
                });

            // Seed default reasons
            migrationBuilder.Sql("INSERT INTO DetentionReasons (ReasonName, IsActive) VALUES ('Power Failure', 1)");
            migrationBuilder.Sql("INSERT INTO DetentionReasons (ReasonName, IsActive) VALUES ('Compressor', 1)");
            migrationBuilder.Sql("INSERT INTO DetentionReasons (ReasonName, IsActive) VALUES ('Labour Short', 1)");
            migrationBuilder.Sql("INSERT INTO DetentionReasons (ReasonName, IsActive) VALUES ('Other', 1)");

            migrationBuilder.AddColumn<int>(
                name: "DetentionReasonId",
                table: "MajorDetention",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateIndex(
                name: "IX_MajorDetention_DetentionReasonId",
                table: "MajorDetention",
                column: "DetentionReasonId");

            migrationBuilder.AddForeignKey(
                name: "FK_MajorDetention_DetentionReasons_DetentionReasonId",
                table: "MajorDetention",
                column: "DetentionReasonId",
                principalTable: "DetentionReasons",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_MajorDetention_DetentionReasons_DetentionReasonId",
                table: "MajorDetention");

            migrationBuilder.DropTable(
                name: "DetentionReasons");

            migrationBuilder.DropIndex(
                name: "IX_MajorDetention_DetentionReasonId",
                table: "MajorDetention");

            migrationBuilder.DropColumn(
                name: "DetentionReasonId",
                table: "MajorDetention");

            migrationBuilder.RenameColumn(
                name: "Minutes",
                table: "MajorDetention",
                newName: "PowerFailure");

            migrationBuilder.AddColumn<double>(
                name: "Compressor",
                table: "MajorDetention",
                type: "float",
                nullable: false,
                defaultValue: 0.0);

            migrationBuilder.AddColumn<double>(
                name: "LabourShort",
                table: "MajorDetention",
                type: "float",
                nullable: false,
                defaultValue: 0.0);

            migrationBuilder.AddColumn<double>(
                name: "Other",
                table: "MajorDetention",
                type: "float",
                nullable: false,
                defaultValue: 0.0);
        }
    }
}
