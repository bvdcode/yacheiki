import { fetchApi } from "../../shared/apiRequest";
import type { UserPreferences } from "./userPreferences";

export type SessionUser = {
  id: string;
  username: string;
  isAdmin: boolean;
  hasPassword: boolean;
  openIdLinked: boolean;
  pictureUrl: string | null;
  preferences?: Partial<UserPreferences> & Record<string, string | undefined>;
};

export type SessionStatus = {
  setupRequired: boolean;
  openIdEnabled: boolean;
  disablePasswordSignIn: boolean;
  user: SessionUser | null;
  requestToken: string;
};

export type OpenIdSettings = {
  issuer: string;
  clientId: string;
  callbackUrl: string;
  hasClientSecret: boolean;
  enabled: boolean;
  allowRegistration: boolean;
  disablePasswordSignIn: boolean;
};

export type OpenIdSettingsInput = Omit<OpenIdSettings, "hasClientSecret"> & {
  clientSecret: string | null;
};

export type AccountSession = {
  id: string;
  signedInAt: string;
  method: 0 | 1 | 2;
  mcpClientName: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  isCurrent: boolean;
};

type AccountActivity = {
  active: AccountSession[];
  history: AccountSession[];
};

export const sessionKey = ["session"];
export const accountActivityKey = (userId: string) => [
  "accountActivity",
  userId,
];

export async function readSession(
  signal?: AbortSignal,
): Promise<SessionStatus> {
  const response = await fetchApi("/api/auth/session", { signal });
  return response.json();
}

export async function readAccountActivity(
  signal: AbortSignal,
): Promise<AccountActivity> {
  return (await fetchApi("/api/auth/activity", { signal })).json();
}

export async function readOpenIdSettings(
  signal: AbortSignal,
): Promise<OpenIdSettings | null> {
  const response = await fetchApi("/api/admin/openid", { signal });
  return response.status === 204 ? null : response.json();
}

export async function changeAccount(
  path: string,
  requestToken: string,
  method: "POST" | "PUT" | "DELETE",
  input?: object,
  signal?: AbortSignal,
): Promise<void> {
  await fetchApi(path, {
    method,
    ...(signal && { signal }),
    headers: {
      "X-CSRF-Token": requestToken,
      "Content-Type": "application/json",
    },
    body: input === undefined ? undefined : JSON.stringify(input),
  });
}
