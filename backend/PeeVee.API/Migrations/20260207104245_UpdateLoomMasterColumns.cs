using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PeeVee.API.Migrations
{
    /// <inheritdoc />
    public partial class UpdateLoomMasterColumns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameColumn(
                name: "SpecialFeature",
                table: "LoomMaster",
                newName: "WvgShed");

            migrationBuilder.RenameColumn(
                name: "Section",
                table: "LoomMaster",
                newName: "NoOfFrames");

            migrationBuilder.RenameColumn(
                name: "LycraAttachment",
                table: "LoomMaster",
                newName: "LoomWidth");

            migrationBuilder.RenameColumn(
                name: "Frame",
                table: "LoomMaster",
                newName: "LoomType");

            migrationBuilder.RenameColumn(
                name: "Description",
                table: "LoomMaster",
                newName: "Ags");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameColumn(
                name: "WvgShed",
                table: "LoomMaster",
                newName: "SpecialFeature");

            migrationBuilder.RenameColumn(
                name: "NoOfFrames",
                table: "LoomMaster",
                newName: "Section");

            migrationBuilder.RenameColumn(
                name: "LoomWidth",
                table: "LoomMaster",
                newName: "LycraAttachment");

            migrationBuilder.RenameColumn(
                name: "LoomType",
                table: "LoomMaster",
                newName: "Frame");

            migrationBuilder.RenameColumn(
                name: "Ags",
                table: "LoomMaster",
                newName: "Description");
        }
    }
}
