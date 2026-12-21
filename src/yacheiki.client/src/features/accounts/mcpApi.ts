import { fetchApi } from "../../shared/apiRequest";

export const mcpSettingsChannel = "yacheiki-mcp-settings";
export const mcpConsentPath = "/mcp/authorize";

export type McpSettings = { enabled: boolean; endpoint: string };

export type McpConsentDetails = {
  enabled: boolean;
  clientName: string;
  redirectUri: string;
};

export function readMcpSettings(signal: AbortSignal): Promise<McpSettings> {
  return fetchApi("/api/auth/mcp", { signal }).then((response) =>
    response.json(),
  );
}

export async function readMcpConsent(
  request: string,
  signal: AbortSignal,
): Promise<McpConsentDetails> {
  const params = new URLSearchParams({ request });
  return (await fetchApi(`/api/mcp/consent?${params}`, { signal })).json();
}

export async function saveMcpConsent(
  request: string,
  requestToken: string,
  approved: boolean,
): Promise<{ redirectUrl: string }> {
  const response = await fetchApi("/api/mcp/consent", {
    method: "POST",
    headers: {
      "X-CSRF-Token": requestToken,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ request, approved }),
  });
  return response.json();
}
