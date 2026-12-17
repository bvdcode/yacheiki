// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using System.Security.Claims;
using Yacheiki.Server.Auth;
using Yacheiki.Server.Extensions;
using Yacheiki.Server.Handlers.Auth;
using Yacheiki.Server.Handlers.Auth.OpenId;
using Yacheiki.Server.Models;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Controllers
{
    [ApiController]
    [Route("api/auth")]
    [AutoValidateAntiforgeryToken]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class AuthController(IMediator mediator, IAntiforgery antiforgery,
        ILogger<AuthController> logger) : ControllerBase
    {
        [HttpGet("session")]
        public async Task<IActionResult> GetSessionAsync(CancellationToken ct)
        {
            SessionStatus session = await mediator.Send(new ReadSession(Session.GetUserId(User)), ct);
            AntiforgeryTokenSet tokens = antiforgery.GetAndStoreTokens(HttpContext);
            return Ok(new
            {
                session.SetupRequired,
                session.OpenIdEnabled,
                session.DisablePasswordSignIn,
                session.User,
                tokens.RequestToken,
            });
        }

        [HttpPost("setup")]
        [EnableRateLimiting(AccountsRegistration.AnonymousAuthRateLimit)]
        public async Task<IActionResult> SetupAsync(InitialAdminInput input, CancellationToken ct)
        {
            User? user = await mediator.Send(new CreateInitialAdmin(input), ct);
            return await SignInAsync(user, input.TimeZone);
        }

        [HttpPost("login")]
        [EnableRateLimiting(AccountsRegistration.AnonymousAuthRateLimit)]
        public async Task<IActionResult> LoginAsync(Credentials input, CancellationToken ct)
        {
            User? user = await mediator.Send(new SignInWithPassword(input), ct);
            return await SignInAsync(user, input.TimeZone);
        }

        [HttpPost("logout")]
        [Authorize]
        public async Task<IActionResult> LogoutAsync(CancellationToken ct)
        {
            if (Session.GetUserId(User) is Guid userId && Session.GetSessionId(User) is Guid id)
            {
                await mediator.Send(new EndAccountSession(userId, id), ct);
            }
            await HttpContext.SignOutAsync(Session.Scheme);
            return NoContent();
        }

        [HttpGet("activity")]
        [Authorize]
        public async Task<IActionResult> ActivityAsync(CancellationToken ct)
        {
            return Session.GetUserId(User) is Guid userId
                ? Ok(await mediator.Send(new ReadAccountActivity(userId, Session.GetSessionId(User)), ct))
                : Unauthorized();
        }

        [HttpPut("password")]
        [Authorize]
        [EnableRateLimiting(AccountsRegistration.PasswordChangeRateLimit)]
        public async Task<IActionResult> ChangePasswordAsync(ChangePasswordInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid userId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new ChangePassword(userId, input), ct) ? NoContent() : StatusCode(StatusCodes.Status422UnprocessableEntity);
        }

        [HttpPut("preferences/{key}")]
        [Authorize]
        public async Task<IActionResult> PutPreferenceAsync(string key, UserPreferenceInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid userId)
            {
                return Unauthorized();
            }

            PreferenceUpdateResult result = await mediator.Send(new UpdateUserPreference(userId, key, input.Value), ct);
            return result switch
            {
                PreferenceUpdateResult.Updated => NoContent(),
                PreferenceUpdateResult.Invalid => BadRequest(),
                PreferenceUpdateResult.MissingUser => Unauthorized(),
                _ => throw new InvalidOperationException($"Unexpected preference update result: {result}"),
            };
        }

        [HttpPost("openid/login")]
        [EnableRateLimiting(AccountsRegistration.AnonymousAuthRateLimit)]
        public Task<IActionResult> LoginWithOpenIdAsync([FromForm] string? timeZone, [FromForm] string? returnUrl)
        {
            return StartOpenIdAsync(null, timeZone, Url.IsLocalUrl(returnUrl) && returnUrl!.StartsWith('/') ? returnUrl : null);
        }

        [HttpPost("openid/link")]
        [Authorize]
        public Task<IActionResult> LinkOpenIdAsync()
        {
            string? session = User.FindFirstValue(Session.SessionIdClaim);
            return session is null ? Task.FromResult<IActionResult>(Unauthorized()) : StartOpenIdAsync(session);
        }

        [HttpDelete("openid/link")]
        [Authorize]
        public async Task<IActionResult> UnlinkOpenIdAsync(CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid userId)
            {
                return Unauthorized();
            }
            return await mediator.Send(new UnlinkOpenIdAccount(userId), ct) ? NoContent() : Conflict();
        }

        private async Task<IActionResult> SignInAsync(User? user, string? timeZone)
        {
            if (user is null)
            {
                return Unauthorized();
            }
            await Session.SignInAsync(HttpContext, user, timeZone, SignInMethod.Password);
            return NoContent();
        }

        private async Task<IActionResult> StartOpenIdAsync(string? linkSession, string? timeZone = null, string? returnUri = null)
        {
            if (!HttpContext.RequestServices.GetRequiredService<OpenIdOptions>().Enabled)
            {
                return LocalRedirect(OpenIdEvents.FailureLocation(linkSession, returnUri));
            }

            AuthenticationProperties properties = new() { RedirectUri = returnUri ?? "/" };
            if (timeZone is not null && UserPreferences.IsValid("timeZone", timeZone))
            {
                properties.SetString("timeZone", timeZone);
            }
            if (linkSession is not null)
            {
                properties.SetString(OpenIdOptions.LinkSessionKey, linkSession);
            }
            try
            {
                await HttpContext.ChallengeAsync(OpenIdOptions.Scheme, properties);
                return new EmptyResult();
            }
            catch (Exception exception) when (!Response.HasStarted
                && (exception is InvalidOperationException || exception is HttpRequestException))
            {
                logger.LogWarning("Could not start an OpenID Connect challenge ({ErrorType})", exception.GetType().Name);
                return LocalRedirect(OpenIdEvents.FailureLocation(linkSession, returnUri));
            }
        }
    }
}
