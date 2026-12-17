// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>


namespace Yacheiki.Server
{
    public class Program
    {
        public static Task Main(string[] args)
        {
            WebApplicationBuilder builder = WebApplication.CreateBuilder(args);
            builder.Services.AddHealthChecks();

            WebApplication app = builder.Build();
            app.MapHealthChecks("/health");
            return app.RunAsync();
        }
    }
}
