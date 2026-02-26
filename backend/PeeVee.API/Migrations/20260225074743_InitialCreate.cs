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
                name: "AppPages",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Route = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppPages", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "DailyProduction",
                columns: table => new
                {
                    ProductionId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ProductionDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ShiftName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    LoomNo = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    SortNo = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    BeamNo = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    RPM = table.Column<int>(type: "int", nullable: true),
                    Efficiency = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    RunMinutes = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    StopMinutes = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    ProductionPick = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    ProductionMeters = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DailyProduction", x => x.ProductionId);
                });

            migrationBuilder.CreateTable(
                name: "DetentionData",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Date = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Shift = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    LoomNo = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    BeamKnotting = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    BeamGaitting = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    Electrical = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    General = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    PowerFailure = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    Compressor = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    LabourShort = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    Other = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    TotalDetention = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    Remarks = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsManualEntry = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DetentionData", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "DetentionReasons",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ReasonName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Sequence = table.Column<int>(type: "int", nullable: false),
                    ExcludeFromTotal = table.Column<bool>(type: "bit", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DetentionReasons", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "FormulaMaster",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Expression = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    EffectiveFrom = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Scope = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FormulaMaster", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ImportHistories",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    FileName = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    ImportedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ImportHistories", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "KnottingGaittingData",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Date = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Shift = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    LoomNo = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Category = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    TimeHours = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    Remarks = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsManualEntry = table.Column<bool>(type: "bit", nullable: false),
                    CreatedBy = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CreatedDate = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_KnottingGaittingData", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "LoomGroups",
                columns: table => new
                {
                    GroupId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    GroupName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    LoomRanges = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LoomGroups", x => x.GroupId);
                });

            migrationBuilder.CreateTable(
                name: "LoomMaster",
                columns: table => new
                {
                    LoomId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    NoOfFrames = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    LoomNo = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    Ags = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    LoomType = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    LoomWidth = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    WvgShed = table.Column<string>(type: "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LoomMaster", x => x.LoomId);
                });

            migrationBuilder.CreateTable(
                name: "MachineProductionData",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Date = table.Column<DateTime>(type: "datetime2", nullable: false),
                    MachineName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ShiftA = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    ShiftB = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    ShiftC = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    TotalProduction = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    Remarks = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsManualEntry = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MachineProductionData", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ReportAdditionalInfo",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Date = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Remarks = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    PlantUnitToday = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    PlantUnitUpToDate = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ReportAdditionalInfo", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Roles",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Description = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Roles", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ShiftMaster",
                columns: table => new
                {
                    ShiftId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ShiftName = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    StartTime = table.Column<TimeSpan>(type: "time", nullable: true),
                    StartUnit = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    EndTime = table.Column<TimeSpan>(type: "time", nullable: true),
                    EndUnit = table.Column<string>(type: "nvarchar(max)", nullable: true)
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
                    EndsInch1 = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    EndsInch2 = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    ReedCount = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    NoOfEndsDent = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    PicksInch1 = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    PicksInch2 = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    PicksInch3 = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    ReedSpace = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Weave = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Direction = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    UnsizedGlm = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    UnsizedGsm = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    HsnCode = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Remarks = table.Column<string>(type: "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SortMaster", x => x.SortId);
                });

            migrationBuilder.CreateTable(
                name: "MajorDetentionEntries",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Date = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Shift = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    GroupId = table.Column<int>(type: "int", nullable: false),
                    LoomType = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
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

            migrationBuilder.CreateTable(
                name: "RolePermissions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RoleId = table.Column<int>(type: "int", nullable: false),
                    AppPageId = table.Column<int>(type: "int", nullable: false),
                    CanView = table.Column<bool>(type: "bit", nullable: false),
                    CanEdit = table.Column<bool>(type: "bit", nullable: false),
                    CanDelete = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RolePermissions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RolePermissions_AppPages_AppPageId",
                        column: x => x.AppPageId,
                        principalTable: "AppPages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_RolePermissions_Roles_RoleId",
                        column: x => x.RoleId,
                        principalTable: "Roles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Email = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    PasswordHash = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    LastActive = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RoleId = table.Column<int>(type: "int", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Users_Roles_RoleId",
                        column: x => x.RoleId,
                        principalTable: "Roles",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "UserLogs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Action = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Details = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    IpAddress = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Timestamp = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserLogs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_UserLogs_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_LoomMaster_LoomNo",
                table: "LoomMaster",
                column: "LoomNo",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MajorDetentionEntries_DetentionReasonId",
                table: "MajorDetentionEntries",
                column: "DetentionReasonId");

            migrationBuilder.CreateIndex(
                name: "IX_MajorDetentionEntries_GroupId",
                table: "MajorDetentionEntries",
                column: "GroupId");

            migrationBuilder.CreateIndex(
                name: "IX_RolePermissions_AppPageId",
                table: "RolePermissions",
                column: "AppPageId");

            migrationBuilder.CreateIndex(
                name: "IX_RolePermissions_RoleId",
                table: "RolePermissions",
                column: "RoleId");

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

            migrationBuilder.CreateIndex(
                name: "IX_UserLogs_Timestamp",
                table: "UserLogs",
                column: "Timestamp");

            migrationBuilder.CreateIndex(
                name: "IX_UserLogs_UserId",
                table: "UserLogs",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Users_RoleId",
                table: "Users",
                column: "RoleId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DailyProduction");

            migrationBuilder.DropTable(
                name: "DetentionData");

            migrationBuilder.DropTable(
                name: "FormulaMaster");

            migrationBuilder.DropTable(
                name: "ImportHistories");

            migrationBuilder.DropTable(
                name: "KnottingGaittingData");

            migrationBuilder.DropTable(
                name: "LoomMaster");

            migrationBuilder.DropTable(
                name: "MachineProductionData");

            migrationBuilder.DropTable(
                name: "MajorDetentionEntries");

            migrationBuilder.DropTable(
                name: "ReportAdditionalInfo");

            migrationBuilder.DropTable(
                name: "RolePermissions");

            migrationBuilder.DropTable(
                name: "ShiftMaster");

            migrationBuilder.DropTable(
                name: "SortMaster");

            migrationBuilder.DropTable(
                name: "UserLogs");

            migrationBuilder.DropTable(
                name: "DetentionReasons");

            migrationBuilder.DropTable(
                name: "LoomGroups");

            migrationBuilder.DropTable(
                name: "AppPages");

            migrationBuilder.DropTable(
                name: "Users");

            migrationBuilder.DropTable(
                name: "Roles");
        }
    }
}
