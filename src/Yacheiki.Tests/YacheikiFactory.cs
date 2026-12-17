// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using System.Globalization;
using Yacheiki.Server;
using Yacheiki.Server.Database;

namespace Yacheiki.Tests
{
    internal class YacheikiFactory(TestOpenIdProvider? backchannel = null) : WebApplicationFactory<Program>
    {
        private readonly NpgsqlConnectionStringBuilder _connection = TestConnection();
        public PauseDocumentSave DocumentSave { get; } = new();

        public HttpClient CreateBrowser(WebApplicationFactory<Program>? instance = null)
        {
            return (instance ?? this).CreateClient(new WebApplicationFactoryClientOptions
            {
                BaseAddress = new Uri("https://yacheiki.test"),
                AllowAutoRedirect = false,
            });
        }

        public WebApplicationFactory<Program> ReplaceContainer()
        {
            return WithWebHostBuilder(builder => builder.UseEnvironment("Production"));
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.ConfigureAppConfiguration(configuration =>
            {
                configuration.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["YACHEIKI_PG_HOST"] = _connection.Host,
                    ["YACHEIKI_PG_PORT"] = _connection.Port.ToString(CultureInfo.InvariantCulture),
                    ["YACHEIKI_PG_DATABASE"] = _connection.Database,
                    ["YACHEIKI_PG_USERNAME"] = _connection.Username,
                    ["YACHEIKI_PG_PASSWORD"] = _connection.Password,
                });
            });
            builder.ConfigureTestServices(services => services.ConfigureDbContext<YacheikiDbContext>(
                options => options.AddInterceptors(DocumentSave)));
            if (backchannel is not null)
            {
                builder.ConfigureTestServices(services => services.Configure<OpenIdConnectOptions>(
                    OpenIdConnectDefaults.AuthenticationScheme, options =>
                    {
                        options.BackchannelHttpHandler = backchannel;
                        Func<RemoteFailureContext, Task> handleFailure = options.Events.OnRemoteFailure;
                        options.Events.OnRemoteFailure = context =>
                        {
                            backchannel.CallbackFailure = context.Failure;
                            return handleFailure(context);
                        };
                    }));
            }
        }

        public override async ValueTask DisposeAsync()
        {
            await base.DisposeAsync();
            DbContextOptions<YacheikiDbContext> options = new DbContextOptionsBuilder<YacheikiDbContext>()
                .UseNpgsql(_connection.ConnectionString).Options;
            await using YacheikiDbContext db = new(options);
            await db.Database.EnsureDeletedAsync();
        }

        private static NpgsqlConnectionStringBuilder TestConnection()
        {
            string connection = Environment.GetEnvironmentVariable("YACHEIKI_TEST_POSTGRES")
                ?? throw new InvalidOperationException("Set YACHEIKI_TEST_POSTGRES to the PostgreSQL integration test server.");
            return new NpgsqlConnectionStringBuilder(connection)
            {
                Database = $"yacheiki_test_{Guid.NewGuid():N}",
                Pooling = false,
            };
        }
    }
}
