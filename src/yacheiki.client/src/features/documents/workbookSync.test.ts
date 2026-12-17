// @vitest-environment node
import { readFileSync } from "node:fs";
import * as engine from "@opencalc/engine";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { synchronize, type SyncState } from "./workbookSync";
import type { DocumentState } from "./documentsApi";
import type { Editor } from "./openCalc";

vi.mock("./live", () => ({ subscribe: () => vi.fn() }));

beforeAll(() => {
  engine.initSync({
    module: Uint8Array.from(
      readFileSync("node_modules/@opencalc/engine/casual_calc_wasm_bg.wasm"),
    ),
  });
});

const server = vi.fn<typeof fetch>();
const states: SyncState[] = [];
let stop: () => void;

function workbook(canEdit = true) {
  const state: DocumentState = {
    document: {
      id: "book",
      revision: 0,
      title: "Budget",
      owner: "owner",
      isOwner: false,
      canEdit,
      modified: "",
    },
    batches: [],
    snapshot: null,
    snapshotRevision: 0,
  };
  return Response.json(state);
}

beforeEach(async () => {
  vi.useFakeTimers();
  server.mockReset().mockResolvedValueOnce(workbook());
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("fetch", server);
  states.length = 0;
  const editor: Editor = {
    wasmApi: () => engine,
    markSaved: vi.fn(),
    setReadOnly: vi.fn(),
    setLocale: vi.fn(),
    setScrollSpeed: vi.fn(),
    setMessages: vi.fn(),
    adoptCollabDocument: vi.fn(),
  };
  stop = synchronize(
    editor,
    "book",
    "",
    (state) => states.push(state),
    vi.fn(),
  );
  await vi.advanceTimersByTimeAsync(1);
  expect(states).toEqual(["saved"]);
  engine.session_set_cell(0, 0, 0, "12");
});

afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("a late acknowledgement cannot apply to a different workbook", async () => {
  let acknowledge!: () => void;
  const response = new Promise<Response>((resolve) => {
    acknowledge = () => resolve(Response.json({ revision: 1 }));
  });
  server.mockReturnValueOnce(response);
  await vi.advanceTimersByTimeAsync(300);
  expect(states.at(-1)).toBe("saving");
  stop();

  engine.collab_end();
  engine.session_new();
  engine.collab_begin(2, 0);
  engine.session_set_cell(0, 0, 0, "99");
  engine.collab_flush();
  acknowledge();
  await vi.advanceTimersByTimeAsync(300);

  expect(engine.collab_revision()).toBe(0);
  expect(engine.collab_unacknowledged()).toBe(true);
  expect(engine.session_cell_input(0, 0, 0)).toBe("99");
});

test("a broken acknowledgement body retries the identical packet", async () => {
  const body = new ReadableStream({
    start(controller) {
      controller.error(new TypeError("Connection closed"));
    },
  });
  server
    .mockResolvedValueOnce(new Response(body))
    .mockResolvedValueOnce(Response.json({ revision: 1 }))
    .mockResolvedValueOnce(
      Response.json({ document: { revision: 1, canEdit: true }, batches: [] }),
    );
  await vi.advanceTimersByTimeAsync(300);
  expect(states.at(-1)).toBe("offline");
  await vi.advanceTimersByTimeAsync(3000);
  expect(server.mock.calls[2][1]?.body).toEqual(server.mock.calls[1][1]?.body);
  expect(engine.collab_revision()).toBe(1);
  expect(engine.collab_unacknowledged()).toBe(false);
  expect(states.at(-1)).toBe("saved");
});

test("a conflict with no newer revision stops instead of resubmitting forever", async () => {
  server.mockImplementation(async (_path, options) =>
    options?.method === "POST"
      ? new Response(null, { status: 409 })
      : workbook(),
  );
  await vi.advanceTimersByTimeAsync(1200);
  expect(server).toHaveBeenCalledTimes(3);
  expect(states.at(-1)).toBe("error");
  expect(engine.collab_unacknowledged()).toBe(true);
});

test("a downgrade while saving keeps the local draft available for export", async () => {
  server
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(workbook(false));
  await vi.advanceTimersByTimeAsync(1000);
  expect(server).toHaveBeenCalledTimes(3);
  expect(states.at(-1)).toBe("error");
  expect(engine.session_cell_input(0, 0, 0)).toBe("12");
  expect(engine.collab_unacknowledged()).toBe(true);
});
