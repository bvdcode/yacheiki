// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { sendBatch } from "./batchTransport";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("one large edit travels as ordered gzip parts in a single request", async () => {
  const text = "Ячейка 📝".repeat(240000);
  const packet = {
    clientId: crypto.randomUUID(),
    sequence: 1,
    baseRevision: 0,
    operations: [{ op: { setValue: { text } }, formulas: {}, styles: {} }],
  };
  const server = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ revision: 1 }));
  vi.stubGlobal("fetch", server);
  expect(
    await sendBatch("/batches", "test", packet, new AbortController().signal),
  ).toBe(1);
  expect(server).toHaveBeenCalledTimes(1);
  const payload = server.mock.calls[0][1]?.body;
  if (!(payload instanceof FormData)) {
    throw new Error("Multipart batch expected");
  }
  const parts = payload.getAll("parts");
  expect(parts.length).toBeGreaterThan(1);
  const bytes: Blob[] = [];
  for (const [i, part] of parts.entries()) {
    if (typeof part === "string") {
      throw new Error("Expected a gzip file");
    }
    expect(part.name).toBe(String(i));
    const stream = part.stream().pipeThrough(new DecompressionStream("gzip"));
    bytes.push(await new Response(stream).blob());
  }
  const data = new Blob(bytes);
  expect(payload.get("length")).toBe(String(data.size));
  expect(await data.text()).toBe(JSON.stringify(packet));
});

test("guest batches carry the access link and tab identity", async () => {
  const packet = {
    clientId: crypto.randomUUID(),
    sequence: 1,
    baseRevision: 0,
    operations: [{ op: { setValue: { text: "guest" } }, formulas: {}, styles: {} }],
  };
  const server = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ revision: 1 }));
  vi.stubGlobal("fetch", server);

  await sendBatch(
    "/batches",
    "test",
    packet,
    new AbortController().signal,
    "view-link",
    "guest-id",
  );

  const url = new URL(String(server.mock.calls[0][0]), "https://yacheiki.test");
  expect(url.searchParams.get("link")).toBe("view-link");
  expect(url.searchParams.get("guest")).toBe("guest-id");
});
