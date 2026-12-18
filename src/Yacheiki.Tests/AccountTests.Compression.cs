// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using NUnit.Framework;
using System.Globalization;
using System.IO.Compression;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Yacheiki.Server.Models;

namespace Yacheiki.Tests
{
    public partial class AccountTests
    {
        [Test]
        public async Task MultipartEditIsAtomicBoundedAndIdempotent()
        {
            await using YacheikiFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            (JsonElement session, string path) = await CreateDocumentAsync(browser);
            const int partSize = 1024 * 1024;
            var edit = new
            {
                clientId = Guid.NewGuid(), sequence = 1, baseRevision = 0,
                operations = new[] { new
                {
                    op = new { batch = Enumerable.Range(0, 80000).Select(row => new { setValue = new
                    {
                        sheet = 0, at = new { row, col = 0 }, value = new { number = row },
                    } }) },
                    formulas = new { }, styles = new { },
                } },
            };
            byte[] bytes = JsonSerializer.SerializeToUtf8Bytes(edit);
            Assert.That(bytes.Length, Is.GreaterThan(4 * partSize));

            async Task<HttpResponseMessage> UploadAsync(int length, bool incomplete = false)
            {
                using HttpRequestMessage request = new(HttpMethod.Post, $"{path}/batches");
                request.Headers.Add("X-CSRF-Token", session.GetProperty("requestToken").GetString());
                using MultipartFormDataContent form = new();
                form.Add(new StringContent(length.ToString(CultureInfo.InvariantCulture)), "length");
                for (int offset = 0; offset < bytes.Length; offset += partSize)
                {
                    using MemoryStream part = new();
                    await using (GZipStream stream = new(part, CompressionLevel.Fastest, leaveOpen: true))
                    {
                        await stream.WriteAsync(bytes.AsMemory(offset, Math.Min(partSize, bytes.Length - offset)));
                    }
                    form.Add(new ByteArrayContent(part.ToArray()), "parts", (offset / partSize).ToString(CultureInfo.InvariantCulture));
                    if (incomplete)
                    {
                        break;
                    }
                }
                request.Content = form;
                return await browser.SendAsync(request);
            }

            using HttpResponseMessage missing = await UploadAsync(bytes.Length, incomplete: true);
            Assert.That(missing.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage overflow = await UploadAsync(bytes.Length - 1);
            Assert.That(overflow.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            Assert.That((await browser.GetFromJsonAsync<DocumentState>(path))!.Document.Revision, Is.Zero);
            using HttpResponseMessage saved = await UploadAsync(bytes.Length);
            saved.EnsureSuccessStatusCode();
            using HttpResponseMessage retry = await UploadAsync(bytes.Length);
            retry.EnsureSuccessStatusCode();

            using HttpRequestMessage read = new(HttpMethod.Get, path);
            read.Headers.AcceptEncoding.ParseAdd("gzip");
            using HttpResponseMessage response = await browser.SendAsync(read);
            Assert.That(response.Content.Headers.ContentEncoding, Does.Contain("gzip"));
            await using GZipStream decoded = new(await response.Content.ReadAsStreamAsync(), CompressionMode.Decompress);
            DocumentState? state = await JsonSerializer.DeserializeAsync<DocumentState>(decoded, JsonSerializerOptions.Web);
            Assert.That(state!.Document.Revision, Is.EqualTo(1));
            Assert.That(state.Batches.Single().Operations, Is.EqualTo(JsonSerializer.Serialize(edit.operations)));
        }
    }
}
