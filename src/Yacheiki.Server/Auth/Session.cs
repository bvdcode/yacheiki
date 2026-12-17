// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.Extensions.Options;
using System.Security.Claims;
using Yacheiki.Server.Handlers.Auth;

namespace Yacheiki.Server.Auth
{
    internal static class Session
    {
        public const string Scheme = CookieAuthenticationDefaults.AuthenticationScheme;
        public const string AdminRole = "Admin";
        public const string SessionIdClaim = "sid";
        public const string RecordedSessionClaim = "recorded-session";

        public static Guid? GetUserId(ClaimsPrincipal principal)
        {
            return Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out Guid id)
                ? id
                : null;
        }

        public static Guid? GetSessionId(ClaimsPrincipal principal)
        {
            return Guid.TryParse(principal.FindFirstValue(SessionIdClaim), out Guid id) ? id : null;
        }

        public static async Task SignInAsync(HttpContext http, User user, string? timeZone, SignInMethod method)
        {
            IMediator mediator = http.RequestServices.GetRequiredService<IMediator>();
            TimeSpan lifetime = http.RequestServices.GetRequiredService<IOptionsMonitor<CookieAuthenticationOptions>>()
                .Get(Scheme).ExpireTimeSpan;
            DateTimeOffset now = DateTimeOffset.UtcNow;
            Guid id = await mediator.Send(new StartAccountSession(user.Id, method, http.Connection.RemoteIpAddress,
                http.Request.Headers.UserAgent.ToString(), (now + lifetime).UtcDateTime, GetSessionId(http.User)), http.RequestAborted);
            List<Claim> claims =
            [
                new(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new(ClaimTypes.Name, user.Username),
                new(SessionIdClaim, id.ToString("N")),
                new(RecordedSessionClaim, string.Empty),
            ];
            if (user.IsAdmin)
            {
                claims.Add(new(ClaimTypes.Role, AdminRole));
            }
            ClaimsPrincipal principal = new(new ClaimsIdentity(claims, Scheme));
            if (timeZone is not null && user.Preferences?.ContainsKey("timeZone") != true)
            {
                await mediator.Send(new UpdateUserPreference(user.Id, "timeZone", timeZone, OnlyIfMissing: true), http.RequestAborted);
            }
            await http.SignInAsync(Scheme, principal, new AuthenticationProperties
            {
                IsPersistent = true,
                IssuedUtc = now,
                ExpiresUtc = now + lifetime,
            });
        }
    }
}
