import { ApiError } from "../../shared/apiRequest";
import { write } from "./documentsApi";
import type { WorkbookStore } from "./workbookStore";

const snapshotInterval = 50;
const snapshotRetryDelay = 30_000;

export class WorkbookCheckpoint {
  private pending = false;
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
    if (
      this.pending ||
      this.signal.aborted ||
      Date.now() < this.retryAt ||
      status !== "saved" ||
      !document?.isOwner ||
      revision === this.rejectedRevision ||
      revision - snapshotRevision < snapshotInterval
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
