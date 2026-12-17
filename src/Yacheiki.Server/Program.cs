// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Yacheiki.Server.Extensions;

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
            builder.Services.AddClientAddressForwarding();

            WebApplication app = builder.Build();
            app.UseClientAddressForwarding();
            app.UseRouting();
            app.UseAuthentication();
            app.UseRateLimiter();
            app.UseAuthorization();
            app.MapControllers();
            app.MapHealthChecks("/health");
            return app.RunAsync();
        }
    }
}
