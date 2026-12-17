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
            builder.Services.AddHealthChecks();
            builder.Services.AddClientAddressForwarding();

            WebApplication app = builder.Build();
            app.UseClientAddressForwarding();
            app.MapHealthChecks("/health");
            return app.RunAsync();
        }
    }
}
