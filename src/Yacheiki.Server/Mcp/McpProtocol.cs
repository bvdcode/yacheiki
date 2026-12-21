// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Http.Extensions;
using Microsoft.AspNetCore.WebUtilities;
using System.Security.Cryptography;
using System.Text;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Mcp
{
    public class McpProtocol(McpProtection protection, McpCodeStore codes)
    {
        public static readonly TimeSpan AccessLifetime = TimeSpan.FromHours(1);
        public static readonly TimeSpan SessionLifetime = TimeSpan.FromDays(90);
        private static readonly TimeSpan ConsentLifetime = TimeSpan.FromMinutes(10);
        private const string ClientPurpose = "client";
        private const string ConsentPurpose = "consent";
        private const string AccessPurpose = "access";
        private const string RefreshPurpose = "refresh";

        public static string Origin(HttpRequest request) => UriHelper.BuildAbsolute(request.Scheme, request.Host, request.PathBase).TrimEnd('/');

        public static string Resource(HttpRequest request) => Origin(request) + McpRoutes.Endpoint;

        public static bool CanAuthorize(HttpRequest request) =>
            Uri.TryCreate(Origin(request), UriKind.Absolute, out Uri? uri) && (request.IsHttps || uri.IsLoopback);

        internal (string Id, string Name)? Register(string? name, string[]? redirectUris)
        {
            if (redirectUris is not { Length: > 0 and <= 5 } || redirectUris.Any(uri => !IsRedirect(uri)))
            {
                return null;
            }
            string clientName = CleanName(name);
            return (protection.Protect(ClientPurpose, new McpClient(clientName, redirectUris)), clientName);
        }

        internal McpConsent? Authorize(McpAuthorizationInput input, string resource)
        {
            McpClient? client = protection.Read<McpClient>(ClientPurpose, input.ClientId);
            if (client is null || input.ResponseType != "code" || input.Method != "S256" || input.Resource != resource
                || ReadScope(input.Scope) is not string scope || !IsPkce(input.Challenge, 43) || input.Challenge!.Length != 43
                || !client.RedirectUris.Contains(input.RedirectUri, StringComparer.Ordinal) || input.State?.Length > 2048)
            {
                return null;
            }
            return new(Fingerprint(input.ClientId!), client.Name, input.RedirectUri!, input.Challenge, resource, scope, input.State);
        }

        internal string ProtectConsent(McpConsent consent) => protection.Protect(ConsentPurpose, consent, ConsentLifetime);

        internal McpConsent? ReadConsent(string? value, string resource)
        {
            McpConsent? consent = protection.Read<McpConsent>(ConsentPurpose, value, expires: true);
            return consent?.Resource == resource ? consent : null;
        }

        internal string Approve(Guid userId, Guid revision, McpConsent consent) => codes.Add(new McpAuthorizationCode(userId, revision, consent));

        internal McpAuthorizationCode? RedeemCode(McpTokenInput input, string resource)
        {
            if (!IsPkce(input.Verifier, 128) || !MatchesResource(input.Resource, resource) || string.IsNullOrEmpty(input.ClientId))
            {
                return null;
            }
            string client = Fingerprint(input.ClientId);
            string challenge = WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.ASCII.GetBytes(input.Verifier!)));
            return codes.Take(input.Code, code =>
                code.Consent.Client == client && code.Consent.Resource == resource && code.Consent.RedirectUri == input.RedirectUri
                && CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(challenge), Encoding.ASCII.GetBytes(code.Consent.Challenge)));
        }

        internal McpCredential? ReadRefresh(McpTokenInput input, string resource)
        {
            if (!MatchesResource(input.Resource, resource) || string.IsNullOrEmpty(input.ClientId))
            {
                return null;
            }
            McpCredential? credential = protection.Read<McpCredential>(RefreshPurpose, input.RefreshToken, expires: true);
            if (credential?.Resource != resource || credential.Client != Fingerprint(input.ClientId)
                || input.Scope is not null && ReadScope(input.Scope) != credential.Scope)
            {
                return null;
            }
            return credential;
        }

        internal McpCredential? ReadAccess(string value, string resource)
        {
            McpCredential? credential = protection.Read<McpCredential>(AccessPurpose, value, expires: true);
            return credential?.Resource == resource ? credential : null;
        }

        internal McpTokenPair Issue(McpCredential credential, DateTime expiresAt)
        {
            TimeSpan remaining = expiresAt - DateTime.UtcNow;
            TimeSpan access = remaining < AccessLifetime ? remaining : AccessLifetime;
            return new(
                protection.Protect(AccessPurpose, credential with { RefreshId = null }, access),
                protection.Protect(RefreshPurpose, credential, remaining),
                (int)access.TotalSeconds, credential.Scope);
        }

        internal static string Redirect(McpConsent consent, string? code)
        {
            Dictionary<string, string?> parameters = code is null ? new() { ["error"] = "access_denied" } : new() { ["code"] = code };
            if (consent.State is not null)
            {
                parameters["state"] = consent.State;
            }
            return QueryHelpers.AddQueryString(consent.RedirectUri, parameters);
        }

        private static bool MatchesResource(string? supplied, string resource) => supplied is null || supplied == resource;
        private static string? ReadScope(string? scope) => scope switch
        {
            null or "" or McpRoutes.Scope => McpRoutes.Scope,
            McpRoutes.PersistentScope or McpRoutes.OfflineAccess + " " + McpRoutes.Scope => McpRoutes.PersistentScope,
            _ => null,
        };

        private static string Fingerprint(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

        private static bool IsRedirect(string? value)
        {
            return value is { Length: > 0 and <= 512 }
                && Uri.TryCreate(value, UriKind.Absolute, out Uri? uri)
                && uri.Fragment.Length == 0 && uri.UserInfo.Length == 0
                && (uri.Scheme == Uri.UriSchemeHttps || (uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback));
        }

        private static bool IsPkce(string? value, int maximum) =>
            value is { Length: >= 43 } && value.Length <= maximum
            && value.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '.' or '_' or '~');

        private static string CleanName(string? value)
        {
            string name = string.Concat((value ?? string.Empty).Where(c => !char.IsControl(c))).Trim();
            return name.Length == 0 ? "MCP" : name[..Math.Min(name.Length, 128)];
        }
    }
}
