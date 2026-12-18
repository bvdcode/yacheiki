import { ApiError } from "../../shared/apiRequest";
import { write } from "./documentsApi";
import { encode, type SheetEngine } from "./openCalc";
import type { WorkbookStore } from "./workbookStore";

const interval = 50;
const retryDelay = 30_000;
const maxSize = 16 * 1024 * 1024;

export function snapshotWriter(
  store: WorkbookStore,
  engine: SheetEngine,
  url: string,
  signal: AbortSignal,
) {
  let busy = false;
  let retryAt = 0;
  let skippedRevision = -1;

  async function save(revision: number, token: string) {
    busy = true;
    try {
      const bytes = engine.session_snapshot();
      if (bytes.length > maxSize) {
        skippedRevision = revision;
        retryAt = Date.now() + retryDelay;
        return;
      }
      await write(
        url + "/snapshot",
        token,
        {
          revision,
          snapshot: encode(bytes),
        },
        "PUT",
        signal,
      );
      if (!signal.aborted) {
        store.setState({ snapshotRevision: revision });
      }
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status !== null &&
        error.status >= 400 &&
        error.status < 500
      ) {
        skippedRevision = revision;
      }
      retryAt = Date.now() + retryDelay;
    } finally {
      busy = false;
    }
  }

  return (token: string) => {
    const { queue, document, snapshotRevision, status } = store.getState();
    if (
      !busy &&
      !signal.aborted &&
      status === "saved" &&
      document?.isOwner &&
      queue &&
      !queue.needsReplay &&
      queue.revision !== skippedRevision &&
      queue.revision - snapshotRevision >= interval &&
      Date.now() >= retryAt &&
      !engine.collab_unacknowledged()
    ) {
      void save(queue.revision, token);
    }
  };
}
