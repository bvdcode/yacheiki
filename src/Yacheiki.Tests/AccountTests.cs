// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using NUnit.Framework;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Yacheiki.Tests
{
    public partial class AccountTests
    {
        private static readonly string Password = Guid.NewGuid().ToString();
        private const string Callback = "https://yacheiki.test/api/auth/openid/callback";

        [Test]
        public async Task LocalPasswordsCanBeShortButCannotBeBlank()
        {
            await using YacheikiFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            JsonElement initial = await SessionAsync(browser);
            const string username = "owner";
            string password = Password[..5];
            using HttpResponseMessage empty = await SendAsync(browser, initial, HttpMethod.Post,
                "/api/auth/setup", new { username, password = " " });
            Assert.That(empty.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage setup = await SendAsync(browser, initial, HttpMethod.Post,
                "/api/auth/setup", new { username, password });
            setup.EnsureSuccessStatusCode();

            string newPassword = Password[..6];
            using HttpResponseMessage change = await SendAsync(browser, await SessionAsync(browser), HttpMethod.Put,
                "/api/auth/password", new { currentPassword = password, newPassword });
            change.EnsureSuccessStatusCode();

            using HttpClient other = factory.CreateBrowser();
            using HttpResponseMessage login = await SendAsync(other, await SessionAsync(other), HttpMethod.Post,
                "/api/auth/login", new { username, password = newPassword });
            login.EnsureSuccessStatusCode();
        }

        [TestCase("scrollSpeed", new[] { "10", "85", "150" }, new[] { "5", "83", "155", "NaN" })]
        [TestCase("ribbonLabels", new[] { "none", "captions", "full" }, new[] { "other", "Full" })]
        public async Task EditorPreferencesAcceptOnlySupportedValues(string key, string[] valid, string[] invalid)
        {
            await using YacheikiFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            using HttpResponseMessage setup = await SendAsync(browser, await SessionAsync(browser), HttpMethod.Post,
                "/api/auth/setup", new { username = "owner", password = Password });
            setup.EnsureSuccessStatusCode();
            JsonElement session = await SessionAsync(browser);
            string path = $"/api/auth/preferences/{key}";
            foreach (string value in valid)
            {
                using HttpResponseMessage save = await SendAsync(browser, session, HttpMethod.Put, path, new { value });
                Assert.That(save.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            }
            foreach (string value in invalid)
            {
                using HttpResponseMessage save = await SendAsync(browser, session, HttpMethod.Put, path, new { value });
                Assert.That(save.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            }
            JsonElement preferences = (await SessionAsync(browser)).GetProperty("user").GetProperty("preferences");
            Assert.That(preferences.GetProperty(key).GetString(), Is.EqualTo(valid[^1]));
        }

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
