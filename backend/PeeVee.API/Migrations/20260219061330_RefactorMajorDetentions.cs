using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class RefactorMajorDetentions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MajorDetention");

            migrationBuilder.AlterColumn<string>(
                name: "ReasonName",
                table: "DetentionReasons",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)");

            migrationBuilder.AddColumn<int>(
                name: "Sequence",
                table: "DetentionReasons",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "MajorDetentionEntries",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Date = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Shift = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    GroupId = table.Column<int>(type: "int", nullable: false),
                    DetentionReasonId = table.Column<int>(type: "int", nullable: false),
                    Minutes = table.Column<double>(type: "float", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MajorDetentionEntries", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MajorDetentionEntries_DetentionReasons_DetentionReasonId",
                        column: x => x.DetentionReasonId,
                        principalTable: "DetentionReasons",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_MajorDetentionEntries_LoomGroups_GroupId",
                        column: x => x.GroupId,
                        principalTable: "LoomGroups",
                        principalColumn: "GroupId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_MajorDetentionEntries_DetentionReasonId",
                table: "MajorDetentionEntries",
                column: "DetentionReasonId");

            migrationBuilder.CreateIndex(
                name: "IX_MajorDetentionEntries_GroupId",
                table: "MajorDetentionEntries",
                column: "GroupId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MajorDetentionEntries");

            migrationBuilder.DropColumn(
                name: "Sequence",
                table: "DetentionReasons");

            migrationBuilder.AlterColumn<string>(
                name: "ReasonName",
                table: "DetentionReasons",
                type: "nvarchar(max)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(100)",
                oldMaxLength: 100);

            migrationBuilder.CreateTable(
                name: "MajorDetention",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    DetentionReasonId = table.Column<int>(type: "int", nullable: false),
                    GroupId = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Date = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Minutes = table.Column<double>(type: "float", nullable: false),
                    Shift = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MajorDetention", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MajorDetention_DetentionReasons_DetentionReasonId",
                        column: x => x.DetentionReasonId,
                        principalTable: "DetentionReasons",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_MajorDetention_LoomGroups_GroupId",
                        column: x => x.GroupId,
                        principalTable: "LoomGroups",
                        principalColumn: "GroupId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_MajorDetention_DetentionReasonId",
                table: "MajorDetention",
                column: "DetentionReasonId");

            migrationBuilder.CreateIndex(
                name: "IX_MajorDetention_GroupId",
                table: "MajorDetention",
                column: "GroupId");
        }
    }
}
