import { ApiError, readJson } from "../../shared/apiRequest";
import {
  path,
  read,
  write,
  type DocumentState,
  type Workbook,
} from "./documentsApi";
import { decode, encode, type Editor } from "./openCalc";
import { RevisionQueue } from "./revisionQueue";
import { subscribe } from "./live";
import type { WorkbookPresence } from "./workbookPresence";

export type SyncState =
  "loading" | "saving" | "saved" | "offline" | "error" | "denied";
const checkpointInterval = 50;
const retryDelay = 2500;
const editDelay = 160;

export function synchronize(
  editor: Editor,
  id: string,
  token: string,
  onState: (state: SyncState) => void,
  onDocument: (document: Workbook) => void,
  presence?: WorkbookPresence,
) {
  const engine = editor.wasmApi();
  const url = path + "/" + id;
  const controller = new AbortController();
  const { signal } = controller;
  let queue: RevisionQueue | undefined;
  let document: Workbook | undefined;
  let snapshotRevision = 0;
  let refresh = true;
  let announced = 0;
  let busy = false;
  let stopped = false;
  let retryAt = 0;
  let restoring = false;
  let lastState: SyncState | undefined;

  function status(next: SyncState) {
    if (!signal.aborted && next !== lastState) {
      lastState = next;
      onState(next);
    }
  }

  async function pull(reset: boolean) {
    refresh = false;
    let after = reset ? undefined : queue?.revision;
    let current = queue;
    let state: DocumentState;
    do {
      state = await read<DocumentState>(
        after === undefined ? url : url + "?after=" + after,
        signal,
      );
      signal.throwIfAborted();
      if (after === undefined) {
        if (engine.protocol_version() !== 13) {
          throw new Error("OpenCalc protocol mismatch");
        }
        engine.collab_end();
        if (state.snapshot) {
          engine.session_load_snapshot(decode(state.snapshot));
        } else {
          engine.session_new();
        }
        snapshotRevision = state.snapshotRevision;
        current = new RevisionQueue(engine, snapshotRevision);
      }
      if (!current) {
        throw new Error("Workbook unavailable");
      }
      for (const batch of state.batches) {
        current.receive(batch);
      }
      if (
        current.revision > state.document.revision ||
        (current.revision < state.document.revision && !state.batches.length)
      ) {
        throw new Error("Incomplete document history");
      }
      after = current.revision;
    } while (after < state.document.revision);
    queue = current;
    if (reset || document?.canEdit !== state.document.canEdit) {
      editor.setReadOnly(!state.document.canEdit);
    }
    document = state.document;
    editor.adoptCollabDocument({
      reason: reset ? "joined" : "remote",
      editable: document.canEdit,
    });
    onDocument(document);
    presence?.loaded();
    if (reset) {
      restoring = false;
    }
  }

  async function submit(current: RevisionQueue) {
    const packet = current.next();
    if (!packet) {
      return;
    }
    status("saving");
    const response = await write(
      url + "/batches",
      token,
      packet,
      "POST",
      signal,
    );
    const result = await readJson<{ revision: number }>(response);
    signal.throwIfAborted();
    current.acknowledge(result.revision);
  }

  async function sync() {
    if (restoring || !queue) {
      await pull(true);
    }
    if (!queue || !document) {
      return;
    }
    if (document.canEdit && engine.collab_unacknowledged()) {
      const base = queue.revision;
      try {
        await submit(queue);
      } catch (error) {
        if (
          !(error instanceof ApiError) ||
          (error.status !== 409 && error.status !== 404)
        ) {
          throw error;
        }
        await pull(false);
        if (
          document.canEdit &&
          (error.status === 404 || queue.revision === base)
        ) {
          throw error;
        }
      }
    }
    if (refresh || announced > queue.revision) {
      await pull(false);
    }
    if (queue.needsReplay) {
      restoring = true;
      editor.setReadOnly(true);
      await pull(true);
    }
    if (engine.collab_unacknowledged()) {
      if (!document.canEdit) {
        throw new Error("Editing permission changed with unsaved local edits");
      }
      status("saving");
      return;
    }
    editor.markSaved();
    status("saved");
    if (
      document.isOwner &&
      queue.revision - snapshotRevision >= checkpointInterval
    ) {
      const revision = queue.revision;
      const snapshot = engine.session_snapshot();
      if (snapshot.length <= 16 * 1024 * 1024) {
        try {
          await write(
            url + "/snapshot",
            token,
            { revision, snapshot: encode(snapshot) },
            "PUT",
            signal,
          );
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 409)) {
            throw error;
          }
        }
      }
      snapshotRevision = revision;
    }
  }

  async function tick() {
    if (stopped || signal.aborted || busy || Date.now() < retryAt) {
      return;
    }
    if (
      queue &&
      !refresh &&
      announced <= queue.revision &&
      !restoring &&
      !engine.collab_unacknowledged() &&
      lastState === "saved"
    ) {
      return;
    }
    busy = true;
    try {
      await sync();
    } catch (error) {
      if (signal.aborted) {
        return;
      }
      if (
        error instanceof ApiError &&
        (error.status === null || error.status >= 500)
      ) {
        status("offline");
        refresh = true;
        retryAt = Date.now() + retryDelay;
      } else {
        stopped = true;
        window.clearInterval(timer);
        disconnect();
        editor.setReadOnly(true);
        status(
          error instanceof ApiError &&
            [401, 403, 404].includes(error.status ?? 0)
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
      if (!changed || changed === id) {
        refresh = true;
        void tick();
      }
    },
    (changed, revision) => {
      if (changed === id) {
        announced = Math.max(announced, revision);
        void tick();
      }
    },
    presence,
  );
  const timer = window.setInterval(() => void tick(), editDelay);
  void tick();
  return () => {
    controller.abort();
    window.clearInterval(timer);
    disconnect();
  };
}
