// @vitest-environment node
import { engine } from "./testEngine";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { synchronize } from "./workbookSync";
import {
  createWorkbookStore,
  type SyncState,
  type WorkbookStore,
} from "./workbookStore";
import type { DocumentState } from "./documentsApi";
import type { Editor } from "./openCalc";

const live = vi.hoisted(() =>
  vi.fn<typeof import("./live").subscribe>(() => vi.fn()),
);
vi.mock("./live", () => ({ subscribe: live }));

const server = vi.fn<typeof fetch>();
const states: SyncState[] = [];
let stop: () => void;
let store: WorkbookStore;
let editor: Editor;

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
  editor = {
    editSurface: null,
    editOriginal: "",
    commit: vi.fn(),
    wasmApi: () => engine,
    markSaved: vi.fn(),
    setReadOnly: vi.fn(),
    setLocale: vi.fn(),
    setScrollSpeed: vi.fn(),
    setMessages: vi.fn(),
    adoptCollabDocument: vi.fn(),
  };
  store = createWorkbookStore();
  store.subscribe((state, previous) => {
    if (previous.status !== state.status) {
      states.push(state.status);
    }
  });
  stop = synchronize(editor, "BOOK", store, () => "", vi.fn());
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
  expect(states.at(-1)).toBe("draft");
  expect(engine.session_cell_input(0, 0, 0)).toBe("12");
  expect(engine.collab_unacknowledged()).toBe(true);
  server.mockResolvedValueOnce(new Response(null, { status: 404 }));
  live.mock.lastCall?.[0]("book");
  await vi.advanceTimersByTimeAsync(200);
  expect(states.at(-1)).toBe("denied");
});

test("an expired session keeps the unacknowledged edit until the same book is accessible again", async () => {
  server.mockResolvedValueOnce(new Response(null, { status: 401 }));
  await vi.advanceTimersByTimeAsync(300);
  expect(states.at(-1)).toBe("locked");
  stop();
  expect(engine.collab_unacknowledged()).toBe(true);
  server
    .mockResolvedValueOnce(workbook())
    .mockResolvedValueOnce(Response.json({ revision: 1 }));
  stop = synchronize(editor, "book", store, () => "fresh", vi.fn());
  await vi.advanceTimersByTimeAsync(300);
  expect(server.mock.calls[2][0]).toBe("/api/documents/book?after=0");
  expect(
    new Headers(server.mock.calls[3][1]?.headers).get("X-CSRF-Token"),
  ).toBe("fresh");
  expect(server.mock.calls[3][1]?.body).toEqual(server.mock.calls[1][1]?.body);
  expect(engine.session_cell_input(0, 0, 0)).toBe("12");
  expect(states.at(-1)).toBe("saved");
});

test("access revoked during sign-in never sends the previous user's edit", async () => {
  stop();
  store.setState({ status: "locked" });
  server.mockResolvedValueOnce(new Response(null, { status: 404 }));
  stop = synchronize(editor, "book", store, () => "fresh", vi.fn());
  await vi.advanceTimersByTimeAsync(300);
  expect(states.at(-1)).toBe("denied");
  expect(server).toHaveBeenCalledTimes(2);
  expect(editor.setReadOnly).toHaveBeenLastCalledWith(true);
});

test("a rejected snapshot leaves the owner able to submit the next revision", async () => {
  const queue = store.getState().queue;
  const document = store.getState().document;
  if (!queue || !document) {
    throw new Error("Document not loaded");
  }
  queue.revision = 49;
  store.setState({ document: { ...document, isOwner: true } });
  server
    .mockResolvedValueOnce(Response.json({ revision: 50 }))
    .mockResolvedValueOnce(new Response(null, { status: 400 }))
    .mockResolvedValueOnce(Response.json({ revision: 51 }));
  await vi.advanceTimersByTimeAsync(400);
  expect(server.mock.calls[2][1]?.method).toBe("PUT");
  expect(server.mock.calls[2][1]?.body).toBe('{"revision":50}');
  expect(store.getState().snapshotRevision).toBe(0);
  engine.session_set_cell(0, 1, 0, "second");
  await vi.advanceTimersByTimeAsync(400);
  expect(queue.revision).toBe(51);
  expect(store.getState().status).toBe("saved");
  expect(editor.setReadOnly).not.toHaveBeenCalledWith(true);
});

test("an interrupted structural replay reloads from the snapshot", async () => {
  server.mockResolvedValueOnce(Response.json({ revision: 1 }));
  await vi.advanceTimersByTimeAsync(300);
  const queue = store.getState().queue;
  if (!queue) {
    throw new Error("Document not loaded");
  }
  vi.spyOn(queue, "needsReplay", "get").mockReturnValue(true);
  server.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await vi.advanceTimersByTimeAsync(300);
  expect(store.getState().queue).toBeUndefined();
  expect(editor.setReadOnly).toHaveBeenLastCalledWith(true);

  server.mockResolvedValueOnce(workbook());
  await vi.advanceTimersByTimeAsync(3000);
  expect(server.mock.calls.slice(2).map(([url]) => url)).toEqual([
    "/api/documents/book",
    "/api/documents/book",
  ]);
  expect(store.getState().queue).not.toBe(queue);
  expect(store.getState().status).toBe("saved");
  expect(editor.setReadOnly).toHaveBeenLastCalledWith(false);
});

test("a reconnect loads missed revisions before reporting live updates restored", async () => {
  const callbacks = live.mock.lastCall;
  if (!callbacks) {
    throw new Error("No live subscription");
  }
  const [refresh, notify, , offline] = callbacks;
  server.mockResolvedValueOnce(Response.json({ revision: 1 }));
  await vi.advanceTimersByTimeAsync(300);
  offline?.();
  expect(store.getState().connection).toBe("offline");
  const batch = {
    revision: 2,
    clientId: "other",
    sequence: 1,
    operations: JSON.stringify([
      {
        op: {
          setValue: { sheet: 0, at: { row: 1, col: 0 }, value: { number: 42 } },
        },
        formulas: {},
        styles: {},
      },
    ]),
  };
  server.mockResolvedValueOnce(
    Response.json({
      document: { revision: 2, canEdit: true },
      batches: [batch],
    }),
  );
  refresh();
  expect(store.getState().connection).toBe("offline");
  await vi.advanceTimersByTimeAsync(200);
  expect(store.getState().connection).toBe("online");
  expect(engine.session_cell_input(0, 1, 0)).toBe("42");
  server.mockResolvedValueOnce(
    Response.json({
      document: { revision: 3, canEdit: true },
      batches: [{ ...batch, revision: 3 }],
    }),
  );
  notify("book", 3, "");
  await vi.advanceTimersByTimeAsync(200);
  expect(server.mock.calls.at(-1)?.[0]).toBe("/api/documents/book?after=2");
  expect(store.getState().queue?.revision).toBe(3);
});
