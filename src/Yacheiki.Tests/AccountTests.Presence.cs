// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing.Handlers;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using System.Net;
using System.Text.Json;
using System.Threading.Channels;
using Yacheiki.Server.Hubs;

namespace Yacheiki.Tests
{
    public partial class AccountTests
    {
        private static readonly Uri Origin = new("https://yacheiki.test");

        private static HubConnection Connect(YacheikiFactory factory, CookieContainer cookies)
            => new HubConnectionBuilder().WithUrl(new Uri(Origin, "/api/documents/live"), options =>
            {
                options.Transports = HttpTransportType.LongPolling;
                options.HttpMessageHandlerFactory = _ => new CookieContainerHandler(cookies)
                {
                    InnerHandler = factory.Server.CreateHandler(),
                };
            }).Build();

        [Test]
        public async Task RemovingAccessCancelsPendingJoinsBeforeTheyCanBroadcast()
        {
            await using YacheikiFactory factory = new();
            DocumentPresence presence = factory.Services.GetRequiredService<DocumentPresence>();
            Guid document = Guid.NewGuid();
            Guid user = Guid.NewGuid();
            Guid session = Guid.NewGuid();
            presence.Reserve(document, "tab", user, session);
            await presence.RevokeAsync(document, user);
            Assert.That(await presence.ActivateAsync(document, "tab", "reader", null, default), Is.False);
            presence.Reserve(document, "tab", user, session);
            await presence.EndSessionAsync(session);
            Assert.That(await presence.ActivateAsync(document, "tab", "reader", null, default), Is.False);
            presence.Reserve(document, "tab", user, session);
            presence.Close(document);
            Assert.That(await presence.ActivateAsync(document, "tab", "reader", null, default), Is.False);
        }

        [Test]
        public async Task PresenceRequiresAccessAndStopsAtRevocation()
        {
            await using YacheikiFactory factory = new();
            CookieContainer ownerCookies = new();
            CookieContainer viewerCookies = new();
            using HttpClient owner = factory.CreateDefaultClient(Origin, new CookieContainerHandler(ownerCookies));
            using HttpClient viewer = factory.CreateDefaultClient(Origin, new CookieContainerHandler(viewerCookies));
            (JsonElement session, string path) = await CreateDocumentAsync(owner);
            Guid id = Guid.Parse(path.Split('/')[^1]);
            var account = new { username = "reader", password = Password };
            using HttpResponseMessage add = await SendAsync(owner, session, HttpMethod.Post, "/api/admin/users", account);
            add.EnsureSuccessStatusCode();
            using HttpResponseMessage login = await SendAsync(viewer, await SessionAsync(viewer), HttpMethod.Post, "/api/auth/login", account);
            login.EnsureSuccessStatusCode();

            await using HubConnection editor = Connect(factory, ownerCookies);
            await using HubConnection reader = Connect(factory, viewerCookies);
            Channel<Participant[]> roster = Channel.CreateUnbounded<Participant[]>();
            Channel<WorkbookCursor> updates = Channel.CreateUnbounded<WorkbookCursor>();
            editor.On<Participant[]>("PresenceChanged", members => roster.Writer.TryWrite(members));
            editor.On<Guid, WorkbookCursor>("CursorMoved", (_, cursor) => updates.Writer.TryWrite(cursor));
            using CancellationTokenSource timeout = new(TimeSpan.FromSeconds(15));
            CancellationToken ct = timeout.Token;
            await editor.StartAsync(ct);
            await reader.StartAsync(ct);
            WorkbookCursor start = new(0, 0, 0, 0, 0);
            Assert.That(await editor.InvokeAsync<bool>("JoinDocument", id, start, ct), Is.True);
            Assert.That(await reader.InvokeAsync<bool>("JoinDocument", id, start, ct), Is.False);
            Assert.That(await roster.Reader.ReadAsync(ct), Has.Length.EqualTo(1));
            using HttpResponseMessage grant = await SendAsync(owner, session, HttpMethod.Put,
                $"{path}/members", new { account.username, canEdit = false });
            grant.EnsureSuccessStatusCode();
            Assert.That(await reader.InvokeAsync<bool>("JoinDocument", id, start, ct), Is.True);
            Participant[] pair = await roster.Reader.ReadAsync(ct);
            Assert.That(pair.Select(member => member.Name), Is.EquivalentTo(new[] { "admin", "reader" }));
            Assert.That(pair.Select(member => member.Hue), Is.Unique);
            WorkbookCursor range = new(0, 1, 2, 3, 4);
            await reader.InvokeAsync("MoveCursor", range with { R0 = -1 }, ct);
            await reader.InvokeAsync("MoveCursor", range, ct);
            Assert.That(await updates.Reader.ReadAsync(ct), Is.EqualTo(range));
            using HttpResponseMessage revoke = await SendAsync(owner, session, HttpMethod.Put,
                $"{path}/members", new { account.username, canEdit = (bool?)null });
            revoke.EnsureSuccessStatusCode();
            Assert.That((await roster.Reader.ReadAsync(ct)).Single().Name, Is.EqualTo("admin"));
            await reader.InvokeAsync("MoveCursor", start, ct);
            await using HubConnection secondTab = Connect(factory, ownerCookies);
            await secondTab.StartAsync(ct);
            Assert.That(await secondTab.InvokeAsync<bool>("JoinDocument", id, range, ct), Is.True);
            Assert.That((await roster.Reader.ReadAsync(ct)).Single().Cursor, Is.EqualTo(range));
            Assert.That(updates.Reader.TryRead(out _), Is.False);
            await secondTab.StopAsync(ct);
            Assert.That((await roster.Reader.ReadAsync(ct)).Single().Cursor, Is.EqualTo(start));
            using HttpResponseMessage restore = await SendAsync(owner, session, HttpMethod.Put,
                $"{path}/members", new { account.username, canEdit = true });
            restore.EnsureSuccessStatusCode();
            await using HubConnection rejoined = Connect(factory, viewerCookies);
            await rejoined.StartAsync(ct);
            Assert.That(await rejoined.InvokeAsync<bool>("JoinDocument", id, start, ct), Is.True);
            Assert.That(await roster.Reader.ReadAsync(ct), Has.Length.EqualTo(2));
            using HttpResponseMessage logout = await SendAsync(viewer, await SessionAsync(viewer), HttpMethod.Post, "/api/auth/logout");
            logout.EnsureSuccessStatusCode();
            Assert.That((await roster.Reader.ReadAsync(ct)).Single().Name, Is.EqualTo("admin"));
        }
    }
}
