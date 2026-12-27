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
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };
export type WorkbookSnapshot = { [key: string]: JsonValue };
export type DocumentState = {
  document: Workbook;
  snapshot: WorkbookSnapshot | null;
  snapshotRevision: number;
  batches: Batch[];
};
export type SharedLinks = { view: string | null; edit: string | null };
export const sharedPath = "/api/shared/documents";

export const titleMaxLength = 200;
export const documentsKey = ["documents"];
export const path = "/api/documents";
export function sharedLink(id: string, link: string) {
  return new URL(`/share/${id}#${link}`, window.location.origin).href;
}
export async function read<T>(
  url: string,
  signal?: AbortSignal,
  link?: string,
): Promise<T> {
  const separator = url.includes("?") ? "&" : "?";
  const target = link
    ? url + separator + "link=" + encodeURIComponent(link)
    : url;
  return readJson<T>(await fetchApi(target, { signal }));
}
export function write(
  url: string,
  token: string,
  body: object | undefined,
  method = "POST",
  signal?: AbortSignal,
  link?: string,
) {
  const separator = url.includes("?") ? "&" : "?";
  const target = link
    ? url + separator + "link=" + encodeURIComponent(link)
    : url;
  return fetchApi(target, {
    method,
    headers: { "X-CSRF-Token": token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}
