// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Yacheiki.Server.Extensions;
using Yacheiki.Server.Hubs;

namespace Yacheiki.Server
{
    public class Program
    {
        public static Task Main(string[] args)
        {
            WebApplicationBuilder builder = WebApplication.CreateBuilder(args);
            builder.Services.AddAccounts();
            builder.Services.AddControllersWithViews();
            builder.Services.AddHealthChecks();
            builder.Services.AddMediator();
            builder.Services.AddSignalR();
            builder.Services.AddClientAddressForwarding();

            WebApplication app = builder.Build();
            app.UseClientAddressForwarding();
            app.UseRouting();
            app.UseAuthentication();
            app.UseRateLimiter();
            app.UseAuthorization();
            app.MapControllers();
            app.MapHub<DocumentHub>("/api/documents/live", options => options.CloseOnAuthenticationExpiration = true);
            app.MapHealthChecks("/health");
            return app.RunAsync();
        }
    }
}
