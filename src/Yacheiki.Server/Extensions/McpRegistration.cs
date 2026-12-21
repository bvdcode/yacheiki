// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Primitives;
using ModelContextProtocol.AspNetCore;
using ModelContextProtocol.Protocol;
using Yacheiki.Server.Mcp;

namespace Yacheiki.Server.Extensions
{
    internal static class McpRegistration
    {
        public static IServiceCollection AddYacheikiMcp(this IServiceCollection services)
        {
            services.AddHttpContextAccessor();
            services.AddSingleton<RecalcEngine>();
            services.AddSingleton<McpProtection>();
            services.AddSingleton<McpCodeStore>();
            services.AddSingleton<McpProtocol>();
            services.AddAuthentication().AddScheme<AuthenticationSchemeOptions, McpBearerHandler>(McpRoutes.Scheme, _ => { });
            services.AddAuthorizationBuilder().AddPolicy(McpRoutes.Policy, policy =>
                policy.AddAuthenticationSchemes(McpRoutes.Scheme).RequireAuthenticatedUser());
            services.AddMcpServer(options =>
            {
                options.ServerInfo = new Implementation { Name = "yacheiki", Title = "Yacheiki", Version = "1.0.0" };
            }).WithHttpTransport(options => options.SessionMode = HttpServerSessionMode.Stateless)
                .WithTools<McpWorkbookTools>();
            return services;
        }

        public static IEndpointConventionBuilder MapYacheikiMcp(this IEndpointRouteBuilder endpoints)
        {
            return endpoints.MapMcp(McpRoutes.Endpoint)
                .WithMetadata(new RequestSizeLimitAttribute(4 * 1024 * 1024))
                .RequireAuthorization(McpRoutes.Policy);
        }

        public static IApplicationBuilder UseMcpOriginValidation(this IApplicationBuilder app)
        {
            return app.Use((context, next) =>
            {
                HttpRequest request = context.Request;
                if (request.Path.StartsWithSegments(McpRoutes.Endpoint, out PathString remaining)
                    && (!remaining.HasValue || remaining == "/")
                    && request.Headers.TryGetValue("Origin", out StringValues origin)
                    && (origin.Count != 1 || !string.Equals(origin[0], $"{request.Scheme}://{request.Host.ToUriComponent()}",
                        StringComparison.OrdinalIgnoreCase)))
                {
                    context.Response.StatusCode = StatusCodes.Status403Forbidden;
                    return Task.CompletedTask;
                }
                return next(context);
            });
        }
    }
}
