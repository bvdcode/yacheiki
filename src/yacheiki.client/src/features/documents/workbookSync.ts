import { ApiError } from "../../shared/apiRequest";
import { path, write } from "./documentsApi";
import type { Editor } from "./openCalc";
import { sendBatch } from "./batchTransport";
import { loadWorkbook } from "./workbookLoader";
import { subscribe } from "./live";
import type { WorkbookPresence } from "./workbookPresence";
import {
  documentId,
  type SyncState,
  type WorkbookStore,
} from "./workbookStore";
import type { RevisionQueue } from "./revisionQueue";

const retryDelay = 2500;
const editDelay = 160;
const snapshotInterval = 50;
const snapshotRetryDelay = 30_000;

export function synchronize(
  editor: Editor,
  id: string,
  store: WorkbookStore,
  getToken: () => string,
  refreshSession: () => void,
  presence?: WorkbookPresence,
) {
  const engine = editor.wasmApi();
  const key = documentId(id);
  const url = path + "/" + key;
  const controller = new AbortController();
  const { signal } = controller;
  let refresh = true;
  let announced = 0;
  let busy = false;
  let stopped = false;
  let retryAt = 0;
  let connected = false;
  let started = false;
  let snapshotPending = false;
  let snapshotRetryAt = 0;
  let rejectedSnapshot = -1;

  function status(next: SyncState) {
    if (!signal.aborted && next !== store.getState().status) {
      store.setState({ status: next });
    }
  }

  async function pull() {
    refresh = false;
    await loadWorkbook(editor, url, store, signal);
    signal.throwIfAborted();
    const state = store.getState();
    if (
      connected &&
      !refresh &&
      state.queue &&
      state.queue.revision >= announced &&
      state.connection !== "online"
    ) {
      store.setState({ connection: "online" });
    }
    presence?.loaded();
  }

  async function submit(queue: RevisionQueue) {
    const packet = queue.next();
    if (!packet) {
      return;
    }
    status("saving");
    try {
      const revision = await sendBatch(
        url + "/batches",
        getToken(),
        packet,
        signal,
      );
      signal.throwIfAborted();
      queue.acknowledge(revision);
    } catch (error) {
      if (
        !(error instanceof ApiError) ||
        (error.status !== 409 && error.status !== 404)
      ) {
        throw error;
      }
      await pull();
      if (
        store.getState().document?.canEdit &&
        (error.status === 404 || queue.revision === packet.baseRevision)
      ) {
        throw error;
      }
    }
  }

  async function sync() {
    if (!started || !store.getState().queue || (refresh && connected)) {
      await pull();
      started = true;
    }
    const { queue, document } = store.getState();
    if (!queue || !document) {
      return;
    }
    if (document.canEdit && engine.collab_unacknowledged()) {
      await submit(queue);
    }
    if (refresh || announced > queue.revision) {
      await pull();
    }
    if (queue.needsReplay && !editor.editSurface) {
      store.setState({ queue: undefined });
      editor.setReadOnly(true);
      await pull();
    }
    if (engine.collab_unacknowledged()) {
      if (!store.getState().document?.canEdit) {
        status("draft");
        return;
      }
      status("saving");
      return;
    }
    editor.markSaved();
    status("saved");
  }

  async function checkpoint() {
    const { queue, document, snapshotRevision, status } = store.getState();
    const revision = queue?.revision ?? snapshotRevision;
    if (
      snapshotPending ||
      signal.aborted ||
      Date.now() < snapshotRetryAt ||
      status !== "saved" ||
      !document?.isOwner ||
      revision === rejectedSnapshot ||
      revision - snapshotRevision < snapshotInterval
    ) {
      return;
    }
    snapshotPending = true;
    try {
      await write(url + "/snapshot", getToken(), { revision }, "PUT", signal);
      if (!signal.aborted && store.getState().snapshotRevision < revision) {
        store.setState({ snapshotRevision: revision });
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        rejectedSnapshot = revision;
      }
      snapshotRetryAt = Date.now() + snapshotRetryDelay;
    } finally {
      snapshotPending = false;
    }
  }

  async function tick() {
    if (stopped || signal.aborted || busy || Date.now() < retryAt) {
      return;
    }
    const state = store.getState();
    if (
      started &&
      state.queue &&
      !refresh &&
      announced <= state.queue.revision &&
      !state.queue.needsReplay
    ) {
      if (state.status === "draft") {
        return;
      }
      if (state.status === "saved" && !engine.collab_unacknowledged()) {
        void checkpoint();
        return;
      }
    }
    busy = true;
    try {
      await sync();
      void checkpoint();
    } catch (error) {
      if (signal.aborted) {
        return;
      }
      if (
        error instanceof ApiError &&
        (error.status === null || error.status >= 500)
      ) {
        if (store.getState().status !== "locked") {
          status("offline");
        }
        refresh = true;
        retryAt = Date.now() + retryDelay;
      } else if (error instanceof ApiError && error.status === 401) {
        status("locked");
        started = false;
        retryAt = Date.now() + retryDelay;
        refreshSession();
      } else {
        stopped = true;
        window.clearInterval(timer);
        disconnect();
        editor.setReadOnly(true);
        status(
          (!started && store.getState().status === "locked") ||
            (error instanceof ApiError &&
              (error.status === 403 || error.status === 404))
            ? "denied"
            : "error",
        );
      }
    } finally {
      busy = false;
    }
  }

  const disconnect = subscribe(
    (changed) => {
      if (!changed) {
        connected = true;
      }
      if (!changed || documentId(changed) === key) {
        refresh = true;
        retryAt = 0;
        void tick();
      }
    },
    (changed, revision) => {
      if (documentId(changed) === key) {
        announced = Math.max(announced, revision);
        void tick();
      }
    },
    presence,
    () => {
      connected = false;
      store.setState({ connection: "offline" });
    },
  );
  const timer = window.setInterval(() => void tick(), editDelay);
  void tick();
  return () => {
    controller.abort();
    window.clearInterval(timer);
    disconnect();
  };
}
