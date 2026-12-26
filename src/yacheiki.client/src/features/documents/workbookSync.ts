import { ApiError } from "../../shared/apiRequest";
import { path, sharedPath } from "./documentsApi";
import type { Editor } from "./openCalc";
import { sendBatch } from "./batchTransport";
import { loadWorkbook } from "./workbookLoader";
import { WorkbookCheckpoint } from "./workbookCheckpoint";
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

type SynchronizationOptions = {
  editor: Editor;
  id: string;
  store: WorkbookStore;
  getToken: () => string;
  refreshSession: () => void;
  presence?: WorkbookPresence;
  guestLink?: string;
  guestId?: string;
};

class WorkbookSynchronization {
  private readonly editor: Editor;
  private readonly store: WorkbookStore;
  private readonly getToken: () => string;
  private readonly refreshSession: () => void;
  private readonly presence?: WorkbookPresence;
  private readonly guestLink?: string;
  private readonly guestId?: string;
  private readonly engine: ReturnType<Editor["wasmApi"]>;
  private readonly key: string;
  private readonly url: string;
  private readonly controller = new AbortController();
  private readonly signal = this.controller.signal;
  private readonly checkpoint: WorkbookCheckpoint;
  private refresh = true;
  private announced = 0;
  private busy = false;
  private retryAt = 0;
  private connected = false;
  private started = false;
  private timer?: number;
  private disconnect?: () => void;

  public constructor(options: SynchronizationOptions) {
    this.editor = options.editor;
    this.store = options.store;
    this.getToken = options.getToken;
    this.refreshSession = options.refreshSession;
    this.presence = options.presence;
    this.guestLink = options.guestLink;
    this.guestId = options.guestId;
    this.engine = options.editor.wasmApi();
    this.key = documentId(options.id);
    this.url = (this.guestLink ? sharedPath : path) + "/" + this.key;
    this.checkpoint = new WorkbookCheckpoint(
      this.url,
      this.store,
      this.getToken,
      this.signal,
    );
  }

  public start(): void {
    this.disconnect = subscribe(
      (changed) => {
        if (!changed) {
          this.connected = true;
        }
        if (!changed || documentId(changed) === this.key) {
          this.refresh = true;
          this.retryAt = 0;
          void this.tick();
        }
      },
      (changed, revision) => {
        if (documentId(changed) === this.key) {
          this.announced = Math.max(this.announced, revision);
          void this.tick();
        }
      },
      this.presence,
      () => {
        this.connected = false;
        this.store.setState({ connection: "offline" });
      },
    );
    this.timer = window.setInterval(() => void this.tick(), editDelay);
    void this.tick();
  }

  public stop(): void {
    this.controller.abort();
    if (this.timer !== undefined) {
      window.clearInterval(this.timer);
    }
    this.disconnect?.();
  }

  private setStatus(next: SyncState): void {
    if (!this.signal.aborted && next !== this.store.getState().status) {
      this.store.setState({ status: next });
    }
  }

  private async pull(): Promise<void> {
    this.refresh = false;
    await loadWorkbook(
      this.editor,
      this.url,
      this.store,
      this.signal,
      this.guestLink,
    );
    this.signal.throwIfAborted();
    const state = this.store.getState();
    if (
      this.connected &&
      state.queue &&
      state.queue.revision >= this.announced &&
      state.connection !== "online"
    ) {
      this.store.setState({ connection: "online" });
    }
    this.presence?.loaded();
  }

  private async submit(queue: RevisionQueue): Promise<void> {
    const packet = queue.next();
    if (!packet) {
      return;
    }
    this.setStatus("saving");
    try {
      const revision = await sendBatch(
        this.url + "/batches",
        this.getToken(),
        packet,
        this.signal,
        this.guestLink,
        this.guestId,
      );
      this.signal.throwIfAborted();
      queue.acknowledge(revision);
    } catch (error) {
      if (
        !(error instanceof ApiError) ||
        (error.status !== 409 && error.status !== 404)
      ) {
        throw error;
      }
      await this.pull();
      if (
        this.store.getState().document?.canEdit &&
        (error.status === 404 || queue.revision === packet.baseRevision)
      ) {
        throw error;
      }
    }
  }

  private async synchronizeState(): Promise<void> {
    if (
      !this.started ||
      !this.store.getState().queue ||
      (this.refresh && this.connected)
    ) {
      await this.pull();
      this.started = true;
    }
    const { queue, document } = this.store.getState();
    if (!queue || !document) {
      return;
    }
    if (document.canEdit && this.engine.collab_unacknowledged()) {
      await this.submit(queue);
    }
    if (this.refresh || this.announced > queue.revision) {
      await this.pull();
    }
    if (queue.needsReplay && !this.editor.editSurface) {
      this.store.setState({ queue: undefined });
      this.editor.setReadOnly(true);
      await this.pull();
    }
    if (this.engine.collab_unacknowledged()) {
      if (!this.store.getState().document?.canEdit) {
        this.setStatus("draft");
        return;
      }
      this.setStatus("saving");
      return;
    }
    this.editor.markSaved();
    this.setStatus("saved");
  }

  private shouldWaitForWork(): boolean {
    const state = this.store.getState();
    if (
      !this.started ||
      !state.queue ||
      this.refresh ||
      this.announced > state.queue.revision ||
      state.queue.needsReplay
    ) {
      return false;
    }
    if (state.status === "draft") {
      return true;
    }
    if (state.status === "saved" && !this.engine.collab_unacknowledged()) {
      void this.checkpoint.saveIfNeeded();
      return true;
    }
    return false;
  }

  private handleError(error: Error): void {
    if (this.signal.aborted) {
      return;
    }
    if (
      error instanceof ApiError &&
      (error.status === null || error.status >= 500)
    ) {
      if (this.store.getState().status !== "locked") {
        this.setStatus("offline");
      }
      this.refresh = true;
      this.retryAt = Date.now() + retryDelay;
      return;
    }
    if (error instanceof ApiError && error.status === 401) {
      this.setStatus("locked");
      this.started = false;
      this.retryAt = Date.now() + retryDelay;
      this.refreshSession();
      return;
    }
    this.editor.setReadOnly(true);
    this.setStatus(
      (!this.started && this.store.getState().status === "locked") ||
        (error instanceof ApiError &&
          (error.status === 403 || error.status === 404))
        ? "denied"
        : "error",
    );
    this.stop();
  }

  private async tick(): Promise<void> {
    if (this.signal.aborted || this.busy || Date.now() < this.retryAt) {
      return;
    }
    if (this.shouldWaitForWork()) {
      return;
    }
    this.busy = true;
    try {
      await this.synchronizeState();
      void this.checkpoint.saveIfNeeded();
    } catch (error) {
      this.handleError(
        error instanceof Error ? error : new Error("Synchronization failed"),
      );
    } finally {
      this.busy = false;
    }
  }
}

export function synchronize(
  editor: Editor,
  id: string,
  store: WorkbookStore,
  getToken: () => string,
  refreshSession: () => void,
  presence?: WorkbookPresence,
  guestLink?: string,
  guestId?: string,
) {
  const synchronization = new WorkbookSynchronization({
    editor,
    id,
    store,
    getToken,
    refreshSession,
    presence,
    guestLink,
    guestId,
  });
  synchronization.start();
  return () => synchronization.stop();
}
