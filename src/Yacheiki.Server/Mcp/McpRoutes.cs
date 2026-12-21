// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Mcp
{
    internal static class McpRoutes
    {
        public const string Endpoint = "/api/mcp";
        public const string Authorization = "/oauth/authorize";
        public const string ConsentPage = "/mcp/authorize";
        public const string ConsentApi = "/api/mcp/consent";
        public const string Register = "/oauth/register";
        public const string Token = "/oauth/token";
        public const string AuthorizationMetadata = "/.well-known/oauth-authorization-server";
        public const string ResourceMetadata = "/.well-known/oauth-protected-resource" + Endpoint;
        public const string Scheme = "McpBearer";
        public const string Policy = "McpAccess";
        public const string Scope = "spreadsheets";
        public const string OfflineAccess = "offline_access";
        public const string PersistentScope = Scope + " " + OfflineAccess;
    }
}
