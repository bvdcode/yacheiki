// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Yacheiki.Server.Controllers;
using Yacheiki.Server.Extensions;
using Yacheiki.Server.Handlers.Documents;
using Yacheiki.Server.Hubs;

namespace Yacheiki.Server
{
    public class Program
    {
        public static Task Main(string[] args)
        {
            WebApplicationBuilder builder = WebApplication.CreateBuilder(args);
            builder.Services.AddAccounts();
            builder.Services.AddYacheikiMcp();
            builder.Services.AddControllersWithViews();
            builder.Services.AddHealthChecks();
            builder.Services.AddMediator();
            builder.Services.AddSignalR();
            builder.Services.AddResponseCompression(options => options.EnableForHttps = true);
            builder.Services.AddScoped<DocumentBatchWriter>();
            builder.Services.AddSingleton<DocumentPresence>();
            builder.Services.AddClientAddressForwarding();

            WebApplication app = builder.Build();
            app.UseClientAddressForwarding();
            app.UseDefaultFiles();
            app.UseStaticFiles();
            app.UseRouting();
            app.UseMcpOriginValidation();
            app.UseAuthentication();
            app.UseRateLimiter();
            app.UseAuthorization();
            app.UseWhen(CompressDocumentAttribute.AppliesTo, branch => branch.UseResponseCompression());
            app.MapControllers();
            app.MapYacheikiMcp();
            app.MapFallbackToFile(Mcp.McpRoutes.ConsentPage, "index.html");
            app.MapHub<DocumentHub>("/api/documents/live", options => options.CloseOnAuthenticationExpiration = true);
            app.MapHealthChecks("/health");
            app.MapFallbackToFile("/documents/{id:guid}", "index.html");
            app.MapFallbackToFile("/share/{id:guid}", "index.html");
            app.MapFallbackToFile("/profile", "index.html");
            app.MapFallbackToFile("/admin", "index.html");
            return app.RunAsync();
        }
    }
}
