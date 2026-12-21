import { fetchApi } from "./apiRequest";

const version: string | undefined = import.meta.env.VITE_APP_VERSION;
export const releaseVersion =
  version && version !== "0.0.0-dev" ? version : null;

export async function readReleaseVersion({ signal }: { signal: AbortSignal }) {
  const response = await fetchApi("/version.txt", {
    cache: "no-store",
    signal,
  });
  return (await response.text()).trim();
}

export function hasUpdate(current: string, available: string) {
  return (
    /^\d+\.\d+\.\d+$/.test(available) &&
    available.localeCompare(current, "en", { numeric: true }) > 0
  );
}
