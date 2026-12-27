// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using NUnit.Framework;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Yacheiki.Server.Models;

namespace Yacheiki.Tests
{
    public partial class AccountTests
    {
        private static object EmptyWorkbook => new
        {
            schemaVersion = 1,
            workbookId = "53455300000000000000000000000001",
            sheets = new[] { new { id = "53455300000000000000000000000002", name = "Sheet1" } },
        };

        private static async Task<(JsonElement Session, string Path)> CreateDocumentAsync(HttpClient browser)
        {
            using HttpResponseMessage setup = await SendAsync(browser, await SessionAsync(browser), HttpMethod.Post,
                "/api/auth/setup", new { username = "admin", password = Password });
            setup.EnsureSuccessStatusCode();
            JsonElement session = await SessionAsync(browser);
            Assert.That(session.GetProperty("user").GetProperty("isAdmin").GetBoolean(), Is.True);
            using HttpResponseMessage created = await SendAsync(browser, session, HttpMethod.Post,
                "/api/documents", new { title = "Budget" });
            created.EnsureSuccessStatusCode();
            Guid id = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            return (session, $"/api/documents/{id}");
        }

        private static object Edit(Guid clientId, int revision, int value)
            => new
            {
                clientId, sequence = 1, baseRevision = revision,
                operations = new[] { new { op = new { setValue = new { sheet = 0, at = new { row = 0, col = 0 }, value = new { number = value } } },
                    formulas = new { }, styles = new { } } },
            };

        [Test]
        public async Task ConcurrentEditsRequireRebaseAndAcknowledgementsAreIdempotent()
        {
            await using YacheikiFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            (JsonElement session, string path) = await CreateDocumentAsync(browser);
            Guid[] clients = [Guid.NewGuid(), Guid.NewGuid()];
            Task<HttpResponseMessage> WriteAsync(int i, int revision)
                => SendAsync(browser, session, HttpMethod.Post, $"{path}/batches", Edit(clients[i], revision, i));

            HttpResponseMessage[] responses = await Task.WhenAll(WriteAsync(0, 0), WriteAsync(1, 0));
            Assert.That(responses.Select(r => r.StatusCode), Is.EquivalentTo(new[] { HttpStatusCode.OK, HttpStatusCode.Conflict }));
            int winner = Array.FindIndex(responses, r => r.IsSuccessStatusCode);
            Array.ForEach(responses, response => response.Dispose());
            using HttpResponseMessage retry = await WriteAsync(winner, 0);
            Assert.That((await retry.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("revision").GetInt64(), Is.EqualTo(1));
            using HttpResponseMessage next = await WriteAsync(1 - winner, 1);
            next.EnsureSuccessStatusCode();
            using HttpResponseMessage duplicate = await WriteAsync(winner, 2);
            duplicate.EnsureSuccessStatusCode();
            using HttpResponseMessage changed = await SendAsync(browser, session, HttpMethod.Post,
                $"{path}/batches", Edit(clients[winner], 2, 100));
            Assert.That(changed.StatusCode, Is.EqualTo(HttpStatusCode.Conflict));
            DocumentState? state = await browser.GetFromJsonAsync<DocumentState>(path);
            Assert.That(state!.Document.Revision, Is.EqualTo(2));
            Assert.That(state.Batches.Select(b => b.Revision), Is.EqualTo(new long[] { 1, 2 }));
            Assert.That((await browser.GetFromJsonAsync<DocumentState>($"{path}?after=1"))!.Batches.Single().Revision, Is.EqualTo(2));

            using HttpResponseMessage stale = await SendAsync(browser, session, HttpMethod.Put,
                $"{path}/snapshot", new { revision = 1 });
            Assert.That(stale.StatusCode, Is.EqualTo(HttpStatusCode.Conflict));
            Assert.That((await browser.GetFromJsonAsync<DocumentState>($"{path}?after=0"))!.Batches, Has.Length.EqualTo(2));
        }

        [Test]
        public async Task ConcurrentRetriesOfTheSamePacketAcknowledgeOneRevision()
        {
            await using YacheikiFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            (JsonElement session, string path) = await CreateDocumentAsync(browser);
            object packet = Edit(Guid.NewGuid(), 0, 7);
            Task<HttpResponseMessage> SubmitAsync() => SendAsync(browser, session, HttpMethod.Post, $"{path}/batches", packet);

            factory.DocumentSave.BeforeRevisionWrite = async () =>
            {
                using HttpResponseMessage first = await SubmitAsync();
                first.EnsureSuccessStatusCode();
            };
            using HttpResponseMessage retry = await SubmitAsync();
            retry.EnsureSuccessStatusCode();
            Assert.That((await retry.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("revision").GetInt64(), Is.EqualTo(1));
            DocumentState? state = await browser.GetFromJsonAsync<DocumentState>(path);
            Assert.That(state!.Document.Revision, Is.EqualTo(1));
            Assert.That(state.Batches.Single().Revision, Is.EqualTo(1));
        }

        [Test]
        public async Task ImportedWorkbookKeepsItsBaseSnapshotAndPagesLaterChanges()
        {
            await using YacheikiFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            (JsonElement session, _) = await CreateDocumentAsync(browser);
            using HttpResponseMessage invalid = await SendAsync(browser, session, HttpMethod.Post,
                "/api/documents", new { title = "Invalid", snapshot = new { } });
            Assert.That(invalid.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage created = await SendAsync(browser, session, HttpMethod.Post,
                "/api/documents", new { title = "Import", snapshot = EmptyWorkbook });
            created.EnsureSuccessStatusCode();
            Guid id = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            string path = $"/api/documents/{id}";
            for (int revision = 0; revision < 33; revision++)
            {
                using HttpResponseMessage edit = await SendAsync(browser, session, HttpMethod.Post,
                    $"{path}/batches", Edit(Guid.NewGuid(), revision, revision));
                edit.EnsureSuccessStatusCode();
            }
            using HttpResponseMessage renamed = await SendAsync(browser, session, HttpMethod.Put,
                path, new { title = " Renamed " });
            renamed.EnsureSuccessStatusCode();
            DocumentState? start = await browser.GetFromJsonAsync<DocumentState>(path);
            JsonElement snapshot = start!.Snapshot!.Value;
            Assert.Multiple(() =>
            {
                Assert.That(snapshot.GetProperty("schemaVersion").GetInt32(), Is.EqualTo(1));
                Assert.That(snapshot.GetProperty("workbookId").GetString(),
                    Is.EqualTo("53455300000000000000000000000001"));
                JsonElement sheet = snapshot.GetProperty("sheets")[0];
                Assert.That(sheet.GetProperty("id").GetString(),
                    Is.EqualTo("53455300000000000000000000000002"));
                Assert.That(sheet.GetProperty("name").GetString(), Is.EqualTo("Sheet1"));
            });
            Assert.That(start.Document.Title, Is.EqualTo("Renamed"));
            Assert.That(start.Document.Revision, Is.EqualTo(33));
            Assert.That(start.Batches, Has.Length.EqualTo(32));
            DocumentState? end = await browser.GetFromJsonAsync<DocumentState>($"{path}?after={start.Batches[^1].Revision}");
            Assert.That(end!.Snapshot, Is.Null);
            Assert.That(end.Batches.Single().Revision, Is.EqualTo(33));
        }

        [Test]
        public async Task IncompleteSnapshotsAndOperationsLeaveTheLastReadableRevisionIntact()
        {
            await using YacheikiFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            (JsonElement session, string path) = await CreateDocumentAsync(browser);
            using HttpResponseMessage write = await SendAsync(browser, session, HttpMethod.Post,
                $"{path}/batches", Edit(Guid.NewGuid(), 0, 7));
            write.EnsureSuccessStatusCode();
            using HttpResponseMessage invalid = await SendAsync(browser, session, HttpMethod.Post,
                "/api/documents", new
                {
                    title = "Invalid",
                    snapshot = new { schemaVersion = 1, sheets = new[] { new { name = "Sheet1" } } },
                });
            Assert.That(invalid.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            object[] operations = [new { op = new { batch = Array.Empty<object>() } }];
            using HttpResponseMessage missingTables = await SendAsync(browser, session, HttpMethod.Post,
                $"{path}/batches", new { clientId = Guid.NewGuid(), sequence = 1, baseRevision = 1, operations });
            Assert.That(missingTables.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            DocumentState? reopened = await browser.GetFromJsonAsync<DocumentState>(path);
            Assert.That(reopened!.Snapshot, Is.Null);
            Assert.That(reopened.Document.Revision, Is.EqualTo(1));
            Assert.That(reopened.Batches.Single().Revision, Is.EqualTo(1));
        }

        [Test]
        public async Task OnlyOwnerCanDeleteSharedWorkbookWithHistory()
        {
            await using YacheikiFactory factory = new();
            using HttpClient owner = factory.CreateBrowser();
            using HttpClient peer = factory.CreateBrowser();
            (JsonElement session, string path) = await CreateDocumentAsync(owner);
            var credentials = new { username = "editor", password = Password };
            using HttpResponseMessage add = await SendAsync(owner, session, HttpMethod.Post, "/api/admin/users", credentials);
            add.EnsureSuccessStatusCode();
            using HttpResponseMessage login = await SendAsync(peer, await SessionAsync(peer), HttpMethod.Post, "/api/auth/login", credentials);
            login.EnsureSuccessStatusCode();
            JsonElement editor = await SessionAsync(peer);
            using HttpResponseMessage share = await SendAsync(owner, session, HttpMethod.Put,
                $"{path}/members", new { credentials.username, canEdit = true });
            share.EnsureSuccessStatusCode();
            using HttpResponseMessage edit = await SendAsync(peer, editor, HttpMethod.Post, $"{path}/batches", Edit(Guid.NewGuid(), 0, 1));
            edit.EnsureSuccessStatusCode();

            using HttpResponseMessage denied = await SendAsync(peer, editor, HttpMethod.Delete, path);
            Assert.That(denied.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            using HttpResponseMessage unverified = await owner.DeleteAsync(path);
            Assert.That(unverified.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            Assert.That((await peer.GetFromJsonAsync<DocumentState>(path))!.Batches, Has.Length.EqualTo(1));

            using HttpResponseMessage deleted = await SendAsync(owner, session, HttpMethod.Delete, path);
            Assert.That(deleted.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage repeated = await SendAsync(owner, session, HttpMethod.Delete, path);
            Assert.That(repeated.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            using HttpResponseMessage lateEdit = await SendAsync(peer, editor, HttpMethod.Post, $"{path}/batches", Edit(Guid.NewGuid(), 1, 2));
            Assert.That(lateEdit.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            Assert.That(await owner.GetFromJsonAsync<JsonElement[]>("/api/documents"), Is.Empty);
            Assert.That(await peer.GetFromJsonAsync<JsonElement[]>("/api/documents"), Is.Empty);
        }

        [Test]
        public async Task OnlyOwnerManagesAccessAndEveryWriteRechecksCurrentPermission()
        {
            await using YacheikiFactory factory = new();
            using HttpClient owner = factory.CreateBrowser();
            using HttpClient peer = factory.CreateBrowser();
            (JsonElement session, string path) = await CreateDocumentAsync(owner);
            var credentials = new { username = "reader", password = Password };
            using HttpResponseMessage setup = await SendAsync(peer, await SessionAsync(peer), HttpMethod.Post, "/api/auth/setup", credentials);
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            using HttpResponseMessage add = await SendAsync(owner, session, HttpMethod.Post, "/api/admin/users", credentials);
            add.EnsureSuccessStatusCode();
            using HttpResponseMessage login = await SendAsync(peer, await SessionAsync(peer), HttpMethod.Post, "/api/auth/login", credentials);
            login.EnsureSuccessStatusCode();
            JsonElement reader = await SessionAsync(peer);
            Assert.That(reader.GetProperty("user").GetProperty("isAdmin").GetBoolean(), Is.False);
            using HttpResponseMessage hidden = await peer.GetAsync(path);
            Assert.That(hidden.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            async Task ShareAsync(bool? canEdit)
            {
                using HttpResponseMessage result = await SendAsync(owner, session, HttpMethod.Put,
                    $"{path}/members", new { username = "READER", canEdit });
                result.EnsureSuccessStatusCode();
            }
            await ShareAsync(false);
            using HttpResponseMessage incomplete = await SendAsync(owner, session, HttpMethod.Put,
                $"{path}/members", new { username = "reader" });
            Assert.That(incomplete.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            Assert.That((await peer.GetFromJsonAsync<DocumentState>(path))!.Document.CanEdit, Is.False);
            using HttpResponseMessage denied = await SendAsync(peer, reader, HttpMethod.Post, $"{path}/batches", Edit(Guid.NewGuid(), 0, 1));
            Assert.That(denied.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            await ShareAsync(true);
            factory.DocumentSave.BeforeRevisionWrite = () => ShareAsync(false);
            using HttpResponseMessage interrupted = await SendAsync(peer, reader, HttpMethod.Post, $"{path}/batches", Edit(Guid.NewGuid(), 0, 1));
            Assert.That(interrupted.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            Assert.That((await owner.GetFromJsonAsync<DocumentState>(path))!.Document.Revision, Is.Zero);
            await ShareAsync(true);
            using HttpResponseMessage edit = await SendAsync(peer, reader, HttpMethod.Post, $"{path}/batches", Edit(Guid.NewGuid(), 0, 2));
            edit.EnsureSuccessStatusCode();
            using HttpResponseMessage sharing = await peer.GetAsync($"{path}/members");
            Assert.That(sharing.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            await ShareAsync(null);
            using HttpResponseMessage revoked = await peer.GetAsync(path);
            Assert.That(revoked.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
        }
    }
}
