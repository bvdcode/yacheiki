import { fetchApi, readJson } from "../../shared/apiRequest";

export type Workbook = {
  id: string;
  title: string;
  revision: number;
  owner: string;
  isOwner: boolean;
  canEdit: boolean;
  modified: string;
};
export type Member = { id: string; username: string; canEdit: boolean };
export type Batch = {
  revision: number;
  operations: string;
  clientId: string;
  sequence: number;
};
export type DocumentState = {
  document: Workbook;
  snapshot: string | null;
  snapshotRevision: number;
  batches: Batch[];
};

export const titleMaxLength = 200;
export const documentsKey = ["documents"];
export const path = "/api/documents";
export async function read<T>(url: string, signal?: AbortSignal): Promise<T> {
  return readJson<T>(await fetchApi(url, { signal }));
}
export function write(
  url: string,
  token: string,
  body: object | undefined,
  method = "POST",
  signal?: AbortSignal,
) {
  return fetchApi(url, {
    method,
    headers: { "X-CSRF-Token": token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}
