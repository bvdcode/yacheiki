// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text.Encodings.Web;
using Yacheiki.Server.Auth;
using Yacheiki.Server.Handlers.Auth.Mcp;

namespace Yacheiki.Server.Mcp
{
    internal class McpBearerHandler(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger,
        UrlEncoder encoder, McpProtocol protocol, IMediator mediator) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            if (!AuthenticationHeaderValue.TryParse(Request.Headers.Authorization, out AuthenticationHeaderValue? header)
                || !string.Equals(header.Scheme, "Bearer", StringComparison.OrdinalIgnoreCase) || header.Parameter is null)
            {
                return AuthenticateResult.NoResult();
            }

            McpCredential? credential = protocol.ReadAccess(header.Parameter, McpProtocol.Resource(Request));
            if (credential is null || !McpProtocol.CanAuthorize(Request))
            {
                return AuthenticateResult.Fail("Invalid MCP access token.");
            }
            string? username = await mediator.Send(new ReadMcpPrincipal(credential), Context.RequestAborted);
            if (username is null)
            {
                return AuthenticateResult.Fail("The MCP session is no longer active.");
            }

            ClaimsIdentity identity = new(
            [
                new Claim(ClaimTypes.NameIdentifier, credential.UserId.ToString()),
                new Claim(ClaimTypes.Name, username),
                new Claim(Session.SessionIdClaim, credential.SessionId.ToString()),
            ], Scheme.Name);
            return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name));
        }

        protected override Task HandleChallengeAsync(AuthenticationProperties properties)
        {
            Response.StatusCode = StatusCodes.Status401Unauthorized;
            Response.Headers.WWWAuthenticate = $"Bearer resource_metadata=\"{McpProtocol.Origin(Request)}{McpRoutes.ResourceMetadata}\", scope=\"{McpRoutes.Scope}\"";
            return Task.CompletedTask;
        }
    }
}
