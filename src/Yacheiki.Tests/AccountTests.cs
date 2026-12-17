// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Net.Http.Json;
using System.Text.Json;

namespace Yacheiki.Tests
{
    public partial class AccountTests
    {
        private static readonly string Password = Guid.NewGuid().ToString();
        private const string Callback = "https://yacheiki.test/api/auth/openid/callback";

        private static Task<JsonElement> SessionAsync(HttpClient browser)
        {
            return browser.GetFromJsonAsync<JsonElement>("/api/auth/session");
        }

        private static async Task<HttpResponseMessage> SendAsync(HttpClient browser, JsonElement session, HttpMethod method,
            string path, object? body = null)
        {
            using HttpRequestMessage request = new(method, path);
            request.Headers.Add("X-CSRF-Token", session.GetProperty("requestToken").GetString());
            if (body is not null)
            {
                request.Content = JsonContent.Create(body);
            }
            return await browser.SendAsync(request);
        }

        private static async Task<HttpResponseMessage> StartOpenIdAsync(HttpClient browser, JsonElement session, string action, string returnUrl = "/")
        {
            using FormUrlEncodedContent form = new(new Dictionary<string, string>
            {
                ["__RequestVerificationToken"] = session.GetProperty("requestToken").GetString()!,
                ["timeZone"] = "Asia/Tokyo",
                ["returnUrl"] = returnUrl,
            });
            return await browser.PostAsync($"/api/auth/openid/{action}", form);
        }
    }
}
