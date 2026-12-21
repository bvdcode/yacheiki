// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.WebUtilities;
using Yacheiki.Server.Auth;
using Yacheiki.Server.Extensions;
using Yacheiki.Server.Handlers.Auth.Mcp;
using Yacheiki.Server.Mcp;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Controllers
{
    [ApiController]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class McpOAuthController(McpProtocol protocol, IMediator mediator) : ControllerBase
    {
        [HttpGet(McpRoutes.ResourceMetadata)]
        public IActionResult ResourceMetadata()
        {
            return Ok(new
            {
                resource = McpProtocol.Resource(Request),
                authorization_servers = new[] { McpProtocol.Origin(Request) },
                resource_name = "Yacheiki",
                scopes_supported = new[] { McpRoutes.Scope },
                bearer_methods_supported = new[] { "header" },
            });
        }

        [HttpGet(McpRoutes.AuthorizationMetadata)]
        public IActionResult AuthorizationMetadata()
        {
            string issuer = McpProtocol.Origin(Request);
            return Ok(new
            {
                issuer,
                authorization_endpoint = issuer + McpRoutes.Authorization,
                registration_endpoint = issuer + McpRoutes.Register,
                token_endpoint = issuer + McpRoutes.Token,
                response_types_supported = new[] { "code" },
                grant_types_supported = new[] { "authorization_code", "refresh_token" },
                code_challenge_methods_supported = new[] { "S256" },
                token_endpoint_auth_methods_supported = new[] { "none" },
                scopes_supported = new[] { McpRoutes.Scope, McpRoutes.OfflineAccess },
                resource_indicators_supported = true,
                client_id_metadata_document_supported = false,
            });
        }

        [HttpPost(McpRoutes.Register)]
        [EnableRateLimiting(AccountsRegistration.AnonymousAuthRateLimit)]
        [RequestSizeLimit(16 * 1024)]
        public IActionResult Register(McpClientInput input)
        {
            if (!McpProtocol.CanAuthorize(Request))
            {
                return OAuthError("invalid_request");
            }
            if (protocol.Register(input.Name, input.RedirectUris) is not { } client)
            {
                return OAuthError("invalid_redirect_uri");
            }
            return StatusCode(StatusCodes.Status201Created, new
            {
                client_id = client.Id,
                client_name = client.Name,
                redirect_uris = input.RedirectUris,
                grant_types = new[] { "authorization_code", "refresh_token" },
                response_types = new[] { "code" },
                token_endpoint_auth_method = "none",
                scope = McpRoutes.PersistentScope,
            });
        }

        [HttpGet(McpRoutes.Authorization)]
        public IActionResult AuthorizeClient([FromQuery] McpAuthorizationInput input)
        {
            McpConsent? consent = protocol.Authorize(input, McpProtocol.Resource(Request));
            if (consent is null || !McpProtocol.CanAuthorize(Request))
            {
                return OAuthError("invalid_request");
            }
            return LocalRedirect(QueryHelpers.AddQueryString(McpRoutes.ConsentPage, "request", protocol.ProtectConsent(consent)));
        }

        [HttpGet(McpRoutes.ConsentApi)]
        [Authorize(AuthenticationSchemes = Session.Scheme)]
        public async Task<IActionResult> GetConsentAsync([FromQuery] string request, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid userId)
            {
                return Unauthorized();
            }
            McpConsent? consent = protocol.ReadConsent(request, McpProtocol.Resource(Request));
            if (consent is null)
            {
                return OAuthError("invalid_request");
            }
            Guid? revision = await mediator.Send(new ReadMcpRevision(userId), ct);
            return Ok(new { clientName = consent.Name, redirectUri = consent.RedirectUri, enabled = revision.HasValue });
        }

        [HttpPost(McpRoutes.ConsentApi)]
        [Authorize(AuthenticationSchemes = Session.Scheme)]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> SaveConsentAsync(McpConsentInput input, CancellationToken ct)
        {
            if (Session.GetUserId(User) is not Guid userId)
            {
                return Unauthorized();
            }
            McpConsent? consent = protocol.ReadConsent(input.Request, McpProtocol.Resource(Request));
            if (consent is null)
            {
                return OAuthError("invalid_request");
            }
            if (!input.Approved)
            {
                return Ok(new { redirectUrl = McpProtocol.Redirect(consent, null) });
            }
            if (await mediator.Send(new ReadMcpRevision(userId), ct) is not Guid revision)
            {
                return Forbid();
            }
            string code = protocol.Approve(userId, revision, consent);
            return Ok(new { redirectUrl = McpProtocol.Redirect(consent, code) });
        }

        [HttpPost(McpRoutes.Token)]
        [Consumes("application/x-www-form-urlencoded")]
        [EnableRateLimiting(AccountsRegistration.AnonymousAuthRateLimit)]
        [RequestSizeLimit(16 * 1024)]
        public async Task<IActionResult> TokenAsync([FromForm] McpTokenInput input, CancellationToken ct)
        {
            if (!McpProtocol.CanAuthorize(Request))
            {
                return OAuthError("invalid_request");
            }
            string resource = McpProtocol.Resource(Request);
            McpTokenPair? tokens;
            switch (input.GrantType)
            {
                case "authorization_code":
                    McpAuthorizationCode? authorization = protocol.RedeemCode(input, resource);
                    tokens = authorization is null ? null : await mediator.Send(
                        new CreateMcpSession(authorization, HttpContext.Connection.RemoteIpAddress, Request.Headers.UserAgent.ToString()), ct);
                    break;
                case "refresh_token":
                    McpCredential? credential = protocol.ReadRefresh(input, resource);
                    tokens = credential is null ? null : await mediator.Send(new RefreshMcpSession(credential), ct);
                    break;
                default:
                    return OAuthError("unsupported_grant_type");
            }
            if (tokens is null)
            {
                return OAuthError("invalid_grant");
            }
            return Ok(new
            {
                access_token = tokens.AccessToken,
                refresh_token = tokens.RefreshToken,
                expires_in = tokens.ExpiresIn,
                token_type = "Bearer",
                scope = tokens.Scope,
            });
        }

        private BadRequestObjectResult OAuthError(string code) => BadRequest(new { error = code });
    }
}
