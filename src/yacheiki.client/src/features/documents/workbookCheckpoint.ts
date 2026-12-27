import { ApiError } from "../../shared/apiRequest";
import { write } from "./documentsApi";
import type { WorkbookStore } from "./workbookStore";

const snapshotInterval = 20;
const snapshotMaxAge = 5 * 60 * 1000;
const snapshotRetryDelay = 30_000;

export class WorkbookCheckpoint {
  private pending = false;
  private pendingSince?: number;
  private retryAt = 0;
  private rejectedRevision = -1;
  private readonly url: string;
  private readonly store: WorkbookStore;
  private readonly getToken: () => string;
  private readonly signal: AbortSignal;

  public constructor(
    url: string,
    store: WorkbookStore,
    getToken: () => string,
    signal: AbortSignal,
  ) {
    this.url = url;
    this.store = store;
    this.getToken = getToken;
    this.signal = signal;
  }

  public async saveIfNeeded(): Promise<void> {
    const { queue, document, snapshotRevision, status } = this.store.getState();
    const revision = queue?.revision ?? snapshotRevision;
    const pendingRevisions = revision - snapshotRevision;
    if (pendingRevisions <= 0) {
      this.pendingSince = undefined;
      return;
    }
    const now = Date.now();
    this.pendingSince ??= now;
    if (
      this.pending ||
      this.signal.aborted ||
      Date.now() < this.retryAt ||
      status !== "saved" ||
      !document?.isOwner ||
      revision === this.rejectedRevision ||
      (pendingRevisions < snapshotInterval &&
        now - this.pendingSince < snapshotMaxAge)
    ) {
      return;
    }

    this.pending = true;
    try {
      await write(
        this.url + "/snapshot",
        this.getToken(),
        { revision },
        "PUT",
        this.signal,
      );
      if (
        !this.signal.aborted &&
        this.store.getState().snapshotRevision < revision
      ) {
        this.store.setState({ snapshotRevision: revision });
        this.pendingSince = undefined;
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        this.rejectedRevision = revision;
      }
      this.retryAt = Date.now() + snapshotRetryDelay;
    } finally {
      this.pending = false;
    }
  }
}
