// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using ModelContextProtocol;
using System.Diagnostics;
using System.Text.Json;
using Yacheiki.Server.Models;
using Yacheiki.Server.Models.Dto;

namespace Yacheiki.Server.Mcp
{
    internal class RecalcEngine(IWebHostEnvironment environment, ILogger<RecalcEngine> logger) : IDisposable
    {
        private readonly SemaphoreSlim capacity = new(2);
        private readonly string package = Path.Combine(environment.IsDevelopment()
            ? Path.GetFullPath("../yacheiki.client/public", environment.ContentRootPath)
            : environment.WebRootPath, "opencalc", "pkg");

        public async Task<EngineResult> RunAsync(DocumentState state, IAsyncEnumerable<BatchDto> batches,
            bool editing, Guid clientId, JsonElement action, CancellationToken ct)
        {
            if (!await capacity.WaitAsync(TimeSpan.FromSeconds(5), ct))
            {
                throw new McpException("The workbook engine is busy. Try again shortly.");
            }
            try
            {
                using CancellationTokenSource timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
                timeout.CancelAfter(TimeSpan.FromSeconds(30));
                var payload = new
                {
                    state.Snapshot, state.SnapshotRevision, editing, clientId, batches, action,
                };
                return await ExecuteAsync(payload, timeout.Token);
            }
            catch (OperationCanceledException error) when (!ct.IsCancellationRequested)
            {
                logger.LogWarning("Workbook engine exceeded its time limit for {DocumentId}", state.Document.Id);
                throw new McpException("Workbook processing timed out.", error);
            }
            finally
            {
                capacity.Release();
            }
        }

        private async Task<EngineResult> ExecuteAsync(object payload, CancellationToken ct)
        {
            ProcessStartInfo start = new("node")
            {
                UseShellExecute = false,
                RedirectStandardInput = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true,
                ArgumentList = { "--max-old-space-size=256", Path.Combine(AppContext.BaseDirectory, "Mcp", "recalc.mjs"), package },
            };
            start.Environment.Clear();
            using Process process = Process.Start(start) ?? throw new McpException("Could not start the workbook engine.");
            try
            {
                Task errors = process.StandardError.BaseStream.CopyToAsync(Stream.Null, ct);
                Task<string> output = process.StandardOutput.ReadToEndAsync(ct);
                await JsonSerializer.SerializeAsync(process.StandardInput.BaseStream, payload, JsonSerializerOptions.Web, ct);
                process.StandardInput.Close();
                await process.WaitForExitAsync(ct);
                await errors;
                string response = await output;
                if (process.ExitCode != 0 || string.IsNullOrEmpty(response))
                {
                    logger.LogError("Workbook engine stopped with exit code {ExitCode}", process.ExitCode);
                    throw new McpException("The workbook engine could not process this document.");
                }
                EngineResult? result = JsonSerializer.Deserialize<EngineResult>(response, JsonSerializerOptions.Web);
                if (result?.Error is not null)
                {
                    throw new McpException(result.Error);
                }
                return result ?? throw new McpException("Invalid workbook response.");
            }
            finally
            {
                if (!process.HasExited)
                {
                    process.Kill();
                }
            }
        }

        public void Dispose() => capacity.Dispose();
    }
}
