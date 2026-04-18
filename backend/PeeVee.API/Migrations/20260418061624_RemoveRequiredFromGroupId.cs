using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class RemoveRequiredFromGroupId : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_MajorDetentionEntries_LoomGroups_GroupId",
                table: "MajorDetentionEntries");

            migrationBuilder.AlterColumn<int>(
                name: "GroupId",
                table: "MajorDetentionEntries",
                type: "int",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "int");

            migrationBuilder.AddForeignKey(
                name: "FK_MajorDetentionEntries_LoomGroups_GroupId",
                table: "MajorDetentionEntries",
                column: "GroupId",
                principalTable: "LoomGroups",
                principalColumn: "GroupId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_MajorDetentionEntries_LoomGroups_GroupId",
                table: "MajorDetentionEntries");

            migrationBuilder.AlterColumn<int>(
                name: "GroupId",
                table: "MajorDetentionEntries",
                type: "int",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.AddForeignKey(
                name: "FK_MajorDetentionEntries_LoomGroups_GroupId",
                table: "MajorDetentionEntries",
                column: "GroupId",
                principalTable: "LoomGroups",
                principalColumn: "GroupId",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
