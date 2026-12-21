using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Yacheiki.Server.Migrations
{
    /// <inheritdoc />
    public partial class _20261221012113_AddMcpSessions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "McpRevision",
                table: "users",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "McpClientName",
                table: "account_sessions",
                type: "character varying(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "McpRefreshTokenId",
                table: "account_sessions",
                type: "uuid",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "McpRevision",
                table: "users");

            migrationBuilder.DropColumn(
                name: "McpClientName",
                table: "account_sessions");

            migrationBuilder.DropColumn(
                name: "McpRefreshTokenId",
                table: "account_sessions");
        }
    }
}
