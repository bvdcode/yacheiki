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
        [Test]
        public async Task OpenIdRegistrationCreatesPasswordlessUserWithoutClaimingAnExistingAccount()
        {
            using TestOpenIdProvider provider = new();
            await using YacheikiFactory factory = new(provider);
            using HttpClient admin = factory.CreateBrowser();
            await ConfigureOpenIdAsync(admin, allowRegistration: true);
            string target = $"/documents/{Guid.NewGuid()}?view=grid";

            using HttpClient browser = factory.CreateBrowser();
            await CompleteOpenIdAsync(browser, provider, "new-user", "reader", target, target);
            JsonElement session = await SessionAsync(browser);
            JsonElement user = session.GetProperty("user");
            string? id = user.GetProperty("id").GetString();
            Assert.Multiple(() =>
            {
                Assert.That(user.GetProperty("username").GetString(), Is.EqualTo("reader"));
                Assert.That(user.GetProperty("isAdmin").GetBoolean(), Is.False);
                Assert.That(user.GetProperty("hasPassword").GetBoolean(), Is.False);
                Assert.That(user.GetProperty("openIdLinked").GetBoolean(), Is.True);
            });
            using HttpResponseMessage unlink = await SendAsync(browser, session, HttpMethod.Delete, "/api/auth/openid/link");
            Assert.That(unlink.StatusCode, Is.EqualTo(HttpStatusCode.Conflict));
            using HttpResponseMessage password = await SendAsync(browser, session, HttpMethod.Put, "/api/auth/password",
                new { currentPassword = Password, newPassword = "another-test-passphrase" });
            Assert.That(password.StatusCode, Is.EqualTo(HttpStatusCode.UnprocessableEntity));
            using HttpResponseMessage logout = await SendAsync(browser, session, HttpMethod.Post, "/api/auth/logout");
            Assert.That(logout.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage login = await SendAsync(browser, await SessionAsync(browser), HttpMethod.Post,
                "/api/auth/login", new { username = "reader", password = Password });
            Assert.That(login.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));

            using HttpClient collision = factory.CreateBrowser();
            await CompleteOpenIdAsync(collision, provider, "different-user", "ADMIN");
            JsonElement distinct = (await SessionAsync(collision)).GetProperty("user");
            Assert.That(distinct.GetProperty("username").GetString(), Does.StartWith("ADMIN-"));
            Assert.That(distinct.GetProperty("isAdmin").GetBoolean(), Is.False);

            using HttpResponseMessage disableRegistration = await SaveOpenIdPolicyAsync(admin, false, false);
            Assert.That(disableRegistration.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpClient unregistered = factory.CreateBrowser();
            await CompleteOpenIdAsync(unregistered, provider, "unregistered-user", "guest", target,
                $"{target}&openid=failed");
            Assert.That((await SessionAsync(unregistered)).GetProperty("user").ValueKind, Is.EqualTo(JsonValueKind.Null));
            const string profile = "/profile?view=security#sessions";
            await CompleteOpenIdAsync(browser, provider, "new-user", "changed-name", profile, profile);
            JsonElement returning = (await SessionAsync(browser)).GetProperty("user");
            Assert.That(returning.GetProperty("id").GetString(), Is.EqualTo(id));
            Assert.That(returning.GetProperty("username").GetString(), Is.EqualTo("reader"));
        }

        [Test]
        public async Task OnlyOpenIdCanSignInAfterAdminTurnsOffPasswordSignIn()
        {
            using TestOpenIdProvider provider = new();
            await using YacheikiFactory factory = new(provider);
            using HttpClient admin = factory.CreateBrowser();
            await ConfigureOpenIdAsync(admin, allowRegistration: false);
            using HttpResponseMessage link = await StartOpenIdAsync(admin, await SessionAsync(admin), "link");
            using HttpResponseMessage linked = await admin.GetAsync(provider.Authorize(link.Headers.Location!, Callback, "admin-subject"));
            Assert.That(linked.Headers.Location?.OriginalString, Is.EqualTo("/profile?openid=linked"));

            using HttpResponseMessage earlyDisable = await SaveOpenIdPolicyAsync(admin, false, true);
            Assert.That(earlyDisable.StatusCode, Is.EqualTo(HttpStatusCode.Conflict));

            using HttpClient browser = factory.CreateBrowser();
            await CompleteOpenIdAsync(browser, provider, "admin-subject", "admin");
            using HttpResponseMessage disablePassword = await SaveOpenIdPolicyAsync(browser, false, true);
            Assert.That(disablePassword.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement session = await SessionAsync(browser);
            Assert.That(session.GetProperty("disablePasswordSignIn").GetBoolean(), Is.True);
            using HttpResponseMessage unlink = await SendAsync(browser, session, HttpMethod.Delete, "/api/auth/openid/link");
            Assert.That(unlink.StatusCode, Is.EqualTo(HttpStatusCode.Conflict));
            using HttpResponseMessage disableOpenId = await SaveOpenIdPolicyAsync(browser, false, true, enabled: false);
            Assert.That(disableOpenId.StatusCode, Is.EqualTo(HttpStatusCode.Conflict));

            using HttpClient anonymous = factory.CreateBrowser();
            JsonElement signedOut = await SessionAsync(anonymous);
            Assert.That(signedOut.GetProperty("disablePasswordSignIn").GetBoolean(), Is.True);
            using HttpResponseMessage rejected = await SendAsync(anonymous, signedOut, HttpMethod.Post,
                "/api/auth/login", new { username = "admin", password = Password });
            Assert.That(rejected.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            await CompleteOpenIdAsync(anonymous, provider, "admin-subject", "admin");
            Assert.That((await SessionAsync(anonymous)).GetProperty("user").GetProperty("isAdmin").GetBoolean(), Is.True);

            using HttpResponseMessage enablePassword = await SaveOpenIdPolicyAsync(browser, false, false);
            Assert.That(enablePassword.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpClient passwordBrowser = factory.CreateBrowser();
            using HttpResponseMessage accepted = await SendAsync(passwordBrowser, await SessionAsync(passwordBrowser), HttpMethod.Post,
                "/api/auth/login", new { username = "admin", password = Password });
            Assert.That(accepted.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
        }

        private static async Task ConfigureOpenIdAsync(HttpClient admin, bool allowRegistration)
        {
            using HttpResponseMessage setup = await SendAsync(admin, await SessionAsync(admin), HttpMethod.Post,
                "/api/auth/setup", new { username = "admin", password = Password });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage configured = await SendAsync(admin, await SessionAsync(admin), HttpMethod.Put, "/api/admin/openid",
                new { issuer = TestOpenIdProvider.Issuer, clientId = TestOpenIdProvider.ClientId,
                    clientSecret = TestOpenIdProvider.ClientSecret, callbackUrl = Callback, enabled = true, allowRegistration });
            Assert.That(configured.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
        }

        private static async Task<HttpResponseMessage> SaveOpenIdPolicyAsync(HttpClient admin,
            bool allowRegistration, bool disablePasswordSignIn, bool enabled = true)
        {
            return await SendAsync(admin, await SessionAsync(admin), HttpMethod.Put, "/api/admin/openid",
                new { issuer = TestOpenIdProvider.Issuer, clientId = TestOpenIdProvider.ClientId,
                    callbackUrl = Callback, enabled, allowRegistration, disablePasswordSignIn });
        }

        private static async Task CompleteOpenIdAsync(HttpClient browser, TestOpenIdProvider provider,
            string subject, string username, string returnUrl = "/", string expectedLocation = "/")
        {
            using HttpResponseMessage start = await StartOpenIdAsync(browser, await SessionAsync(browser), "login", returnUrl);
            using HttpResponseMessage callback = await browser.GetAsync(
                provider.Authorize(start.Headers.Location!, Callback, subject, username: username));
            Assert.That(provider.CallbackFailure?.Message, Is.Null);
            Assert.That(callback.Headers.Location?.OriginalString, Is.EqualTo(expectedLocation));
        }
    }
}
