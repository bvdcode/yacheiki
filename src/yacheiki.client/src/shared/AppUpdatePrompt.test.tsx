import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import AppUpdatePrompt from "./AppUpdatePrompt";
import i18n from "./i18n";
import NotificationProvider from "./NotificationProvider";

vi.mock(import("./releaseVersion"), async (original) => ({
  ...(await original()),
  releaseVersion: "0.1.9",
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("checks the current workbook when an update was offered in the catalog", async () => {
  const client = new QueryClient();
  const request = vi.fn(async () => new Response("0.1.10"));
  vi.stubGlobal("fetch", request);
  function prompt(confirm?: () => Promise<boolean>) {
    return (
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <AppUpdatePrompt confirm={confirm} />
        </NotificationProvider>
      </QueryClientProvider>
    );
  }
  const view = render(prompt());
  expect(request).not.toHaveBeenCalled();
  fireEvent(window, new Event("visibilitychange"));
  const update = await screen.findByRole("button", {
    name: i18n.t("pwa.update"),
  });
  const confirm = vi.fn(async () => false);
  view.rerender(prompt(confirm));
  fireEvent.click(update);
  await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
  await waitFor(() => expect(update.hasAttribute("disabled")).toBe(false));
  expect(screen.getByRole("button", { name: i18n.t("pwa.update") })).toBe(
    update,
  );
});
