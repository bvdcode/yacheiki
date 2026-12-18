import { createStore } from "zustand/vanilla";
import type { Workbook } from "./documentsApi";
import type { RevisionQueue } from "./revisionQueue";

export type SyncState =
  | "loading"
  | "saving"
  | "saved"
  | "offline"
  | "draft"
  | "error"
  | "denied"
  | "locked";

type WorkbookState = {
  document?: Workbook;
  queue?: RevisionQueue;
  status: SyncState;
  connection: "connecting" | "online" | "offline";
  snapshotRevision: number;
  replay: boolean;
};

export function createWorkbookStore() {
  return createStore<WorkbookState>(() => ({
    status: "loading",
    connection: "connecting",
    snapshotRevision: 0,
    replay: false,
  }));
}

export type WorkbookStore = ReturnType<typeof createWorkbookStore>;

export function documentId(value: string) {
  return value.toLowerCase();
}
