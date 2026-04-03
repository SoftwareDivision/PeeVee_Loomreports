using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class AddLoomStatusTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddUniqueConstraint(
                name: "AK_SortMaster_SortNo",
                table: "SortMaster",
                column: "SortNo");

            migrationBuilder.CreateTable(
                name: "LoomStatus",
                columns: table => new
                {
                    LoomStatusId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ProductionDate = table.Column<DateOnly>(type: "date", nullable: false),
                    LoomNo = table.Column<int>(type: "int", nullable: false),
                    SortNo = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    EPI = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    PPI = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    Description = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LoomStatus", x => x.LoomStatusId);
                    table.ForeignKey(
                        name: "FK_LoomStatus_LoomMaster_LoomNo",
                        column: x => x.LoomNo,
                        principalTable: "LoomMaster",
                        principalColumn: "LoomId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_LoomStatus_SortMaster_SortNo",
                        column: x => x.SortNo,
                        principalTable: "SortMaster",
                        principalColumn: "SortNo",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_LoomStatus_LoomNo",
                table: "LoomStatus",
                column: "LoomNo");

            migrationBuilder.CreateIndex(
                name: "IX_LoomStatus_ProductionDate",
                table: "LoomStatus",
                column: "ProductionDate");

            migrationBuilder.CreateIndex(
                name: "IX_LoomStatus_ProductionDate_LoomNo",
                table: "LoomStatus",
                columns: new[] { "ProductionDate", "LoomNo" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_LoomStatus_SortNo",
                table: "LoomStatus",
                column: "SortNo");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "LoomStatus");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_SortMaster_SortNo",
                table: "SortMaster");
        }
    }
}
