import { ApiError, fetchApi, readJson } from "../../shared/apiRequest";
import type { Packet } from "./revisionQueue";

const partSize = 1024 * 1024;
const maxBytes = 32 * partSize;
const compressionThreshold = 16 * 1024;

export async function sendBatch(
  url: string,
  token: string,
  packet: Packet,
  signal: AbortSignal,
  link?: string,
  guestId?: string,
) {
  const json = JSON.stringify(packet);
  const headers = new Headers({ "X-CSRF-Token": token });
  let body: string | FormData = json;
  if (json.length >= compressionThreshold) {
    const payload = new Blob([json]);
    if (payload.size > maxBytes) {
      throw new ApiError(413);
    }
    const form = new FormData();
    form.set("length", String(payload.size));
    for (let offset = 0; offset < payload.size; offset += partSize) {
      signal.throwIfAborted();
      const part = payload.slice(offset, offset + partSize);
      const compressed = part
        .stream()
        .pipeThrough(new CompressionStream("gzip"));
      form.append(
        "parts",
        await new Response(compressed).blob(),
        String(offset / partSize),
      );
    }
    body = form;
  } else {
    headers.set("Content-Type", "application/json");
  }
  const parameters = new URLSearchParams();
  if (link) {
    parameters.set("link", link);
  }
  if (guestId) {
    parameters.set("guest", guestId);
  }
  const query = parameters.toString();
  const separator = url.includes("?") ? "&" : "?";
  const target = query ? url + separator + query : url;
  const response = await fetchApi(target, {
    method: "POST",
    signal,
    headers,
    body,
  });
  const result = await readJson<{ revision: number }>(response);
  signal.throwIfAborted();
  return result.revision;
}
