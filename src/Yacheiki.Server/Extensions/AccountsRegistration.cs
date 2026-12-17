// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using System.Threading.RateLimiting;
using Yacheiki.Server.Auth;
using Yacheiki.Server.Handlers.Auth;
using Yacheiki.Server.Services;

namespace Yacheiki.Server.Extensions
{
    internal static class AccountsRegistration
    {
        public const string AnonymousAuthRateLimit = "anonymous-auth";
        public const string PasswordChangeRateLimit = "password-change";

        public static IServiceCollection AddAccounts(this IServiceCollection services)
        {
            services.AddHostedService<AccountStartup>();
            services.AddSingleton(TimeProvider.System);
            services.AddDbContext<YacheikiDbContext>((provider, options) =>
            {
                IConfiguration configuration = provider.GetRequiredService<IConfiguration>();
                options.UseNpgsql(PostgresSettings.ReadConnectionString(configuration));
            });

            services.AddDataProtection().SetApplicationName("Yacheiki").PersistKeysToDbContext<YacheikiDbContext>();

            services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();
            services.AddSingleton<OpenIdOptions>();
            services.AddSingleton<IConfigureOptions<OpenIdConnectOptions>>(provider =>
                provider.GetRequiredService<OpenIdOptions>());
            services.AddAuthentication(Session.Scheme)
                .AddCookie(Session.Scheme, options =>
                {
                    options.Cookie.Name = "__Host-Yacheiki.Session";
                    options.Cookie.Path = "/";
                    options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
                    options.Events.OnRedirectToLogin = context => SetStatus(context.Response, StatusCodes.Status401Unauthorized);
                    options.Events.OnRedirectToAccessDenied = context => SetStatus(context.Response, StatusCodes.Status403Forbidden);
                    options.Events.OnCheckSlidingExpiration = async context =>
                    {
                        if (context.ShouldRenew && context.Principal is { } principal
                            && principal.HasClaim(claim => claim.Type == Session.RecordedSessionClaim)
                            && Session.GetSessionId(principal) is Guid id
                            && Session.GetUserId(principal) is Guid userId)
                        {
                            DateTime expiresAt = DateTime.UtcNow + context.ElapsedTime + context.RemainingTime;
                            IMediator mediator = context.HttpContext.RequestServices.GetRequiredService<IMediator>();
                            context.ShouldRenew = await mediator.Send(new RenewAccountSession(userId, id, expiresAt),
                                context.HttpContext.RequestAborted);
                        }
                    };
                    options.Events.OnValidatePrincipal = async context =>
                    {
                        if (context.Principal is null || Session.GetUserId(context.Principal) is not Guid userId)
                        {
                            context.RejectPrincipal();
                            return;
                        }

                        bool isAdmin = context.Principal.IsInRole(Session.AdminRole);
                        bool recorded = context.Principal.HasClaim(claim => claim.Type == Session.RecordedSessionClaim);
                        Guid? sessionId = Session.GetSessionId(context.Principal);
                        DateTime now = DateTime.UtcNow;
                        YacheikiDbContext db = context.HttpContext.RequestServices.GetRequiredService<YacheikiDbContext>();
                        if (!await db.Users.AnyAsync(user => user.Id == userId && user.IsAdmin == isAdmin
                            && (!recorded || db.AccountSessions.Any(session => session.Id == sessionId
                                && session.UserId == userId && session.EndedAt == null && session.ExpiresAt > now)),
                            context.HttpContext.RequestAborted))
                        {
                            context.RejectPrincipal();
                        }
                    };
                })
                .AddOpenIdConnect(OpenIdOptions.Scheme, _ => { });

            services.AddAuthorization();
            services.AddAntiforgery(options => options.HeaderName = "X-CSRF-Token");
            services.AddRateLimiter(options =>
            {
                options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
                options.AddPolicy(AnonymousAuthRateLimit, context => RateLimitPartition.GetFixedWindowLimiter(
                    context.Connection.RemoteIpAddress,
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 15,
                        Window = TimeSpan.FromMinutes(1),
                    }));
                options.AddPolicy(PasswordChangeRateLimit, context => RateLimitPartition.GetFixedWindowLimiter(
                    Session.GetUserId(context.User),
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 5,
                        Window = TimeSpan.FromMinutes(1),
                    }));
            });
            return services;
        }

        private static Task SetStatus(HttpResponse response, int statusCode)
        {
            response.StatusCode = statusCode;
            return Task.CompletedTask;
        }
    }
}
