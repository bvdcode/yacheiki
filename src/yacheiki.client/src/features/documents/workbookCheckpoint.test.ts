// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import * as documentsApi from "./documentsApi";
import { WorkbookCheckpoint } from "./workbookCheckpoint";
import { RevisionQueue } from "./revisionQueue";
import { engine } from "./testEngine";
import { createWorkbookStore } from "./workbookStore";

const workbook: documentsApi.Workbook = {
  id: "document",
  title: "Budget",
  revision: 0,
  owner: "owner",
  isOwner: true,
  canEdit: true,
  modified: "",
};

afterEach(() => {
  engine.collab_end();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function createCheckpoint(revision: number) {
  const store = createWorkbookStore();
  const queue = new RevisionQueue(engine, 0);
  queue.revision = revision;
  store.setState({
    document: { ...workbook, revision },
    queue,
    status: "saved",
    connection: "online",
    snapshotRevision: 0,
  });
  return new WorkbookCheckpoint(
    "/api/documents/document",
    store,
    () => "token",
    new AbortController().signal,
  );
}

test("stores a snapshot after twenty revisions", async () => {
  vi.spyOn(documentsApi, "write").mockResolvedValue(new Response());
  const checkpoint = createCheckpoint(20);

  await checkpoint.saveIfNeeded();

  expect(documentsApi.write).toHaveBeenCalledOnce();
});

test("stores a snapshot after five minutes with fewer revisions", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  vi.spyOn(documentsApi, "write").mockResolvedValue(new Response());
  const checkpoint = createCheckpoint(1);

  await checkpoint.saveIfNeeded();
  expect(documentsApi.write).not.toHaveBeenCalled();

  vi.advanceTimersByTime(5 * 60 * 1000);
  await checkpoint.saveIfNeeded();

  expect(documentsApi.write).toHaveBeenCalledOnce();
});

test("does not snapshot an untouched document", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  vi.spyOn(documentsApi, "write").mockResolvedValue(new Response());
  const checkpoint = createCheckpoint(0);

  vi.advanceTimersByTime(5 * 60 * 1000);
  await checkpoint.saveIfNeeded();

  expect(documentsApi.write).not.toHaveBeenCalled();
});
