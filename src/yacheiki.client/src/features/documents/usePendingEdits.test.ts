// @vitest-environment node
import { engine } from "./testEngine";
import { beforeEach, expect, test, vi } from "vitest";
import { createWorkbookStore } from "./workbookStore";
import { finishEditing, hasPendingEdits } from "./usePendingEdits";
import { RevisionQueue } from "./revisionQueue";
import type { Editor } from "./openCalc";

let editor: Editor;
let queue: RevisionQueue;
let store: ReturnType<typeof createWorkbookStore>;
beforeEach(() => {
  engine.collab_end();
  engine.session_new();
  queue = new RevisionQueue(engine, 0);
  store = createWorkbookStore();
  store.setState({
    status: "saved",
    queue,
    document: {
      id: "book",
      title: "Budget",
      revision: 0,
      canEdit: true,
      isOwner: true,
      owner: "owner",
      modified: "",
    },
  });
  let draft: { value: string } | null = { value: "Active" };
  const original = "";
  editor = {
    wasmApi: () => engine,
    get editOriginal() {
      return original;
    },
    get editSurface() {
      return draft;
    },
    commit(value) {
      engine.session_set_cell(0, 0, 0, value);
      draft = null;
      return true;
    },
    adoptCollabDocument: vi.fn(),
    markSaved: vi.fn(),
    setReadOnly: vi.fn(),
    setLocale: vi.fn(),
    setScrollSpeed: vi.fn(),
    setMessages: vi.fn(),
  };
});

test("navigation commits an active cell and waits for the server acknowledgement", async () => {
  expect(engine.collab_unacknowledged()).toBe(false);
  expect(hasPendingEdits(editor)).toBe(true);
  const discard = vi.fn();
  const left = vi.fn();
  const result = finishEditing(editor, store, discard).then(left);
  expect(queue.next()).toBeDefined();
  store.setState({ status: "saving" });
  await Promise.resolve();
  expect(left).not.toHaveBeenCalled();
  queue.acknowledge(1);
  store.setState({ status: "saved" });
  await result;
  expect(left).toHaveBeenCalledWith(true);
  expect(discard).not.toHaveBeenCalled();
  expect(engine.session_cell_input(0, 0, 0)).toBe("Active");
});

test("an open editor with the original value has no pending edits", () => {
  editor.editSurface!.value = "";
  expect(hasPendingEdits(editor)).toBe(false);
});

test("invalid input stays in the editor", async () => {
  editor.commit = () => false;
  expect(await finishEditing(editor, store, vi.fn())).toBe(false);
  expect(hasPendingEdits(editor)).toBe(true);
});

test("losing the connection during navigation requires a discard decision", async () => {
  const discard = vi.fn(() => false);
  const result = finishEditing(editor, store, discard);
  store.setState({ status: "offline" });
  expect(await result).toBe(false);
  expect(discard).toHaveBeenCalledOnce();
  expect(engine.collab_unacknowledged()).toBe(true);
});
