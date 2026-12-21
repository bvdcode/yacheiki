// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net.ServerSentEvents;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text;
using Yacheiki.Server.Database;
using Yacheiki.Server;

namespace Yacheiki.Tests
{
    public class McpTests
    {
        private const string Endpoint = "/api/mcp";
        private const string Resource = "https://yacheiki.test" + Endpoint;
        private const string Callback = "https://client.test/callback";
        private const string Verifier = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

        [Test]
        public async Task ConnectsMcpThroughOAuthAndRevokesItsAccountSession()
        {
            await using YacheikiFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            using HttpClient client = factory.CreateBrowser();
            string csrf = await SetUpAsync(browser);

            client.DefaultRequestHeaders.Add("Origin", "https://different.test");
            using HttpResponseMessage foreignOrigin = await RpcAsync(client, null, "tools/list");
            client.DefaultRequestHeaders.Remove("Origin");
            Assert.That(foreignOrigin.StatusCode, Is.EqualTo(HttpStatusCode.Forbidden));
            using HttpResponseMessage stream = await client.GetAsync(Endpoint);
            Assert.That(stream.StatusCode, Is.EqualTo(HttpStatusCode.MethodNotAllowed));
            using HttpResponseMessage denied = await RpcAsync(browser, null, "tools/list");
            Assert.That(denied.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            Assert.That(denied.Headers.WwwAuthenticate.ToString(), Does.Contain("/.well-known/oauth-protected-resource/api/mcp"));
            JsonElement metadata = await client.GetFromJsonAsync<JsonElement>("/.well-known/oauth-protected-resource/api/mcp");
            Assert.That(metadata.GetProperty("resource").GetString(), Is.EqualTo(Resource));

            using HttpResponseMessage register = await client.PostAsJsonAsync("/oauth/register", new
            {
                client_name = "Test client",
                redirect_uris = new[] { Callback },
            });
            Assert.That(register.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            JsonElement registration = await ReadAsync(register);
            Assert.That(registration.GetProperty("client_name").GetString(), Is.EqualTo("Test client"));
            string clientId = registration.GetProperty("client_id").GetString()!;
            string consentRequest = await AuthorizeAsync(client, clientId);
            using HttpResponseMessage disabled = await ChangeAsync(browser, HttpMethod.Post, "/api/mcp/consent", csrf,
                new { request = consentRequest, approved = true });
            Assert.That(disabled.StatusCode, Is.EqualTo(HttpStatusCode.Forbidden));

            using HttpResponseMessage enable = await ChangeAsync(browser, HttpMethod.Put, "/api/auth/mcp", csrf, new { enabled = true });
            Assert.That(enable.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage csrfFailure = await browser.PostAsJsonAsync("/api/mcp/consent", new { request = consentRequest, approved = true });
            Assert.That(csrfFailure.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage approved = await ChangeAsync(browser, HttpMethod.Post, "/api/mcp/consent", csrf,
                new { request = consentRequest, approved = true });
            approved.EnsureSuccessStatusCode();
            Uri redirect = new((await ReadAsync(approved)).GetProperty("redirectUrl").GetString()!);
            Assert.That(redirect.GetLeftPart(UriPartial.Path), Is.EqualTo(Callback));
            Assert.That(QueryHelpers.ParseQuery(redirect.Query)["state"].ToString(), Is.EqualTo("client-state"));
            string code = QueryHelpers.ParseQuery(redirect.Query)["code"].ToString();

            using HttpResponseMessage badVerifier = await ExchangeAsync(client, clientId, code, new string('x', 43));
            Assert.That(badVerifier.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage exchange = await ExchangeAsync(client, clientId, code, Verifier);
            exchange.EnsureSuccessStatusCode();
            JsonElement tokens = await ReadAsync(exchange);
            string access = tokens.GetProperty("access_token").GetString()!;
            string refresh = tokens.GetProperty("refresh_token").GetString()!;
            using HttpResponseMessage replay = await ExchangeAsync(client, clientId, code, Verifier);
            Assert.That(replay.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));

            await VerifyWorkbookToolsAsync(client, access);
            Assert.That(tokens.GetProperty("expires_in").GetInt32(), Is.EqualTo(3600));
            Assert.That(tokens.GetProperty("scope").GetString(), Is.EqualTo("spreadsheets offline_access"));
            await using WebApplicationFactory<Program> replacement = factory.ReplaceContainer();
            using HttpClient restarted = factory.CreateBrowser(replacement);
            using HttpResponseMessage resumed = await RpcAsync(restarted, access, "tools/list");
            resumed.EnsureSuccessStatusCode();
            JsonElement renewed = await VerifyRenewalAsync(factory, restarted, clientId, refresh);
            Assert.That(renewed.GetProperty("scope").GetString(), Is.EqualTo("spreadsheets offline_access"));
            using HttpResponseMessage refreshReplay = await RefreshAsync(client, clientId, refresh);
            Assert.That(refreshReplay.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));

            JsonElement activity = await browser.GetFromJsonAsync<JsonElement>("/api/auth/activity");
            JsonElement connection = activity.GetProperty("active").EnumerateArray()
                .Single(session => session.GetProperty("method").GetInt32() == 2);
            Assert.That(connection.GetProperty("mcpClientName").GetString(), Is.EqualTo("Test client"));
            using HttpResponseMessage revoke = await ChangeAsync(browser, HttpMethod.Delete,
                $"/api/auth/mcp/sessions/{connection.GetProperty("id").GetGuid()}", csrf);
            Assert.That(revoke.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage revoked = await RpcAsync(client, renewed.GetProperty("access_token").GetString(), "tools/list");
            Assert.That(revoked.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            using HttpResponseMessage revokedRefresh = await RefreshAsync(client, clientId, renewed.GetProperty("refresh_token").GetString()!);
            Assert.That(revokedRefresh.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
        }

        private static async Task VerifyWorkbookToolsAsync(HttpClient client, string access)
        {
            using HttpResponseMessage initialize = await RpcAsync(client, access, "initialize", new
            {
                protocolVersion = "2025-11-25",
                capabilities = new { },
                clientInfo = new { name = "Test", version = "1" },
            });
            initialize.EnsureSuccessStatusCode();
            using HttpResponseMessage tools = await RpcAsync(client, access, "tools/list");
            tools.EnsureSuccessStatusCode();
            JsonElement[] descriptors = (await ReadRpcAsync(tools)).GetProperty("result").GetProperty("tools").EnumerateArray().ToArray();
            Assert.That(descriptors.Select(tool => tool.GetProperty("name").GetString()), Is.EquivalentTo(new[]
            {
                "create_document", "get_document", "list_documents", "rename_document",
                "list_sheets", "add_sheet", "delete_sheet", "duplicate_sheet", "rename_sheet",
                "write_cells", "read_range", "clear_range", "find_cells",
                "insert_rows", "delete_rows", "insert_columns", "delete_columns",
            }));
            foreach (JsonElement tool in descriptors)
            {
                if (tool.TryGetProperty("outputSchema", out JsonElement schema))
                {
                    JsonElement result = schema.GetProperty("properties").GetProperty("result");
                    Assert.That(result.ValueKind, Is.EqualTo(JsonValueKind.Object));
                    Assert.That(result.TryGetProperty("type", out _), Is.True);
                }
                JsonElement scheme = tool.GetProperty("_meta").GetProperty("securitySchemes").EnumerateArray().Single();
                Assert.That(scheme.GetProperty("type").GetString(), Is.EqualTo("oauth2"));
                Assert.That(scheme.GetProperty("scopes").EnumerateArray().Single().GetString(), Is.EqualTo("spreadsheets"));
            }

            JsonElement created = await CallAsync(client, access, "create_document", new { title = "Quarterly" });
            Guid id = created.GetProperty("documentId").GetGuid();
            Assert.That(created.GetProperty("url").GetString(), Is.EqualTo($"https://yacheiki.test/documents/{id}"));
            Assert.That(created.GetProperty("revision").GetInt64(), Is.Zero);
            JsonElement renamed = await CallAsync(client, access, "rename_document", new { documentId = id, title = "Annual" });
            Assert.That(renamed.GetProperty("title").GetString(), Is.EqualTo("Annual"));
            JsonElement listed = await CallAsync(client, access, "list_documents", new { search = "ANNU" });
            Assert.That(listed.GetProperty("documents").EnumerateArray().Single().GetProperty("documentId").GetGuid(), Is.EqualTo(id));
            using HttpResponseMessage stale = await RpcAsync(client, access, "tools/call",
                new { name = "add_sheet", arguments = new { documentId = id, expectedRevision = 4, name = "Data" } });
            Assert.That((await ReadRpcAsync(stale)).GetProperty("result").GetProperty("isError").GetBoolean(), Is.True);
        }

        private static async Task<JsonElement> CallAsync(HttpClient client, string access, string name, object arguments)
        {
            using HttpResponseMessage response = await RpcAsync(client, access, "tools/call", new { name, arguments });
            response.EnsureSuccessStatusCode();
            JsonElement result = (await ReadRpcAsync(response)).GetProperty("result");
            string content = result.GetProperty("content")[0].GetProperty("text").GetString()!;
            Assert.That(result.TryGetProperty("isError", out JsonElement error) && error.GetBoolean(), Is.False, content);
            return JsonSerializer.Deserialize<JsonElement>(content);
        }

        private static async Task<JsonElement> VerifyRenewalAsync(YacheikiFactory factory, HttpClient client, string clientId, string refresh)
        {
            await using AsyncServiceScope scope = factory.Services.CreateAsyncScope();
            YacheikiDbContext db = scope.ServiceProvider.GetRequiredService<YacheikiDbContext>();
            AccountSession session = await db.AccountSessions.SingleAsync(item => item.Method == SignInMethod.Mcp);
            Assert.That(session.ExpiresAt, Is.EqualTo(DateTime.UtcNow.AddDays(90)).Within(TimeSpan.FromMinutes(1)));
            session.ExpiresAt = DateTime.UtcNow.AddDays(1);
            await db.SaveChangesAsync();
            using HttpResponseMessage rotated = await RefreshAsync(client, clientId, refresh);
            rotated.EnsureSuccessStatusCode();
            await db.Entry(session).ReloadAsync();
            Assert.That(session.ExpiresAt, Is.EqualTo(DateTime.UtcNow.AddDays(90)).Within(TimeSpan.FromMinutes(1)));
            return await ReadAsync(rotated);
        }

        private static async Task<string> AuthorizeAsync(HttpClient client, string clientId)
        {
            string location = QueryHelpers.AddQueryString("/oauth/authorize", new Dictionary<string, string?>
            {
                ["client_id"] = clientId,
                ["redirect_uri"] = Callback,
                ["response_type"] = "code",
                ["code_challenge_method"] = "S256",
                ["code_challenge"] = WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.ASCII.GetBytes(Verifier))),
                ["resource"] = Resource,
                ["state"] = "client-state",
                ["scope"] = "offline_access spreadsheets",
            });
            using HttpResponseMessage response = await client.GetAsync(location);
            Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.Redirect));
            Uri redirect = new(client.BaseAddress!, response.Headers.Location!);
            Assert.That(redirect.AbsolutePath, Is.EqualTo("/mcp/authorize"));
            return QueryHelpers.ParseQuery(redirect.Query)["request"].ToString();
        }

        private static Task<HttpResponseMessage> ExchangeAsync(HttpClient client, string clientId, string code, string verifier) =>
            PostTokenAsync(client, new Dictionary<string, string>
            {
                ["grant_type"] = "authorization_code",
                ["client_id"] = clientId,
                ["code"] = code,
                ["code_verifier"] = verifier,
                ["redirect_uri"] = Callback,
                ["resource"] = Resource,
            });

        private static Task<HttpResponseMessage> RefreshAsync(HttpClient client, string clientId, string token) =>
            PostTokenAsync(client, new Dictionary<string, string>
            {
                ["grant_type"] = "refresh_token",
                ["client_id"] = clientId,
                ["refresh_token"] = token,
            });

        private static async Task<HttpResponseMessage> PostTokenAsync(HttpClient client, Dictionary<string, string> fields)
        {
            using FormUrlEncodedContent content = new(fields);
            return await client.PostAsync("/oauth/token", content);
        }

        private static async Task<HttpResponseMessage> RpcAsync(HttpClient client, string? access, string method, object? parameters = null)
        {
            using HttpRequestMessage request = new(HttpMethod.Post, Endpoint)
            {
                Content = JsonContent.Create(new { jsonrpc = "2.0", id = 1, method, @params = parameters ?? new { } }),
            };
            request.Headers.Accept.ParseAdd("application/json, text/event-stream");
            request.Headers.Add("MCP-Protocol-Version", "2025-11-25");
            if (access is not null)
            {
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", access);
            }
            return await client.SendAsync(request);
        }

        private static async Task<string> SetUpAsync(HttpClient browser)
        {
            using HttpResponseMessage setup = await ChangeAsync(browser, HttpMethod.Post, "/api/auth/setup",
                await RequestTokenAsync(browser), new { username = "mcp-admin", password = "local-test-passphrase" });
            setup.EnsureSuccessStatusCode();
            return await RequestTokenAsync(browser);
        }

        private static async Task<string> RequestTokenAsync(HttpClient browser)
        {
            JsonElement session = await browser.GetFromJsonAsync<JsonElement>("/api/auth/session");
            return session.GetProperty("requestToken").GetString()!;
        }

        private static async Task<HttpResponseMessage> ChangeAsync(HttpClient client, HttpMethod method, string path, string csrf, object? body = null)
        {
            using HttpRequestMessage request = new(method, path);
            request.Headers.Add("X-CSRF-Token", csrf);
            if (body is not null)
            {
                request.Content = JsonContent.Create(body);
            }
            return await client.SendAsync(request);
        }

        private static Task<JsonElement> ReadAsync(HttpResponseMessage response) => response.Content.ReadFromJsonAsync<JsonElement>();

        private static async Task<JsonElement> ReadRpcAsync(HttpResponseMessage response)
        {
            if (response.Content.Headers.ContentType?.MediaType != "text/event-stream")
            {
                return await ReadAsync(response);
            }
            await using Stream stream = await response.Content.ReadAsStreamAsync();
            await foreach (SseItem<string> message in SseParser.Create(stream).EnumerateAsync())
            {
                if (!string.IsNullOrEmpty(message.Data))
                {
                    return JsonSerializer.Deserialize<JsonElement>(message.Data);
                }
            }
            throw new InvalidOperationException("The MCP response contained no JSON-RPC message.");
        }
    }
}
