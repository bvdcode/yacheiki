import { ApiError } from "../../shared/apiRequest";
import { path } from "./documentsApi";
import type { Editor } from "./openCalc";
import { sendBatch } from "./batchTransport";
import { loadWorkbook } from "./workbookLoader";
import { snapshotWriter } from "./snapshotWriter";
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
  const checkpoint = snapshotWriter(store, engine, url, signal);
  let refresh = true;
  let announced = 0;
  let busy = false;
  let stopped = false;
  let retryAt = 0;
  let connected = false;
  let started = false;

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
    if (!started || store.getState().replay || (refresh && connected)) {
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
      store.setState({ replay: true });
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
      !state.replay &&
      !state.queue.needsReplay
    ) {
      if (state.status === "draft") {
        return;
      }
      if (state.status === "saved" && !engine.collab_unacknowledged()) {
        checkpoint(getToken());
        return;
      }
    }
    busy = true;
    try {
      await sync();
      if (!signal.aborted) {
        checkpoint(getToken());
      }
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
