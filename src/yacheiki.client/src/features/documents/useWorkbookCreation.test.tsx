import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import "../../shared/i18n";
import { AccountToolbarContext } from "../accounts/accountToolbarContext";
import * as api from "./documentsApi";
import { useAnimatedCatalog } from "./useAnimatedCatalog";
import { useWorkbookCreation } from "./useWorkbookCreation";

const toolbar = () => ({
  actions: null,
  setSheet: vi.fn(),
  setGuard: vi.fn(),
  setCreatedId: vi.fn(),
});

const workbook: api.Workbook = {
  id: "new",
  title: "Happy Otter",
  owner: "owner",
  isOwner: true,
  canEdit: true,
  modified: "",
  revision: 0,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("a live catalog update stays out of view until the new workbook opens", async () => {
  let complete!: (response: Response) => void;
  const response = new Promise<Response>((resolve) => {
    complete = resolve;
  });
  const write = vi.spyOn(api, "write").mockReturnValue(response);
  const client = new QueryClient();
  const context = toolbar();
  const initial: api.Workbook[] = [];
  const { result, rerender } = renderHook(
    (catalog: api.Workbook[]) => ({
      creation: useWorkbookCreation("", catalog),
      path: useLocation().pathname,
    }),
    {
      initialProps: initial,
      wrapper: ({ children }) => (
        <MemoryRouter>
          <AccountToolbarContext value={context}>
            <QueryClientProvider client={client}>
              {children}
            </QueryClientProvider>
          </AccountToolbarContext>
        </MemoryRouter>
      ),
    },
  );
  act(() => {
    result.current.creation.create();
    result.current.creation.create();
  });
  await waitFor(() => expect(result.current.creation.opening).toBe(true));
  expect(write).toHaveBeenCalledTimes(1);
  const updated = [workbook];
  rerender(updated);
  expect(result.current.creation.catalog).toBe(initial);
  expect(context.setCreatedId).not.toHaveBeenCalled();
  complete(Response.json({ id: "new" }));
  await waitFor(() => expect(result.current.path).toBe("/documents/new"));
  expect(context.setCreatedId).toHaveBeenCalledExactlyOnceWith("new");
  expect(result.current.creation.catalog).toBe(initial);
  act(() => result.current.creation.reset());
  await waitFor(() => expect(result.current.creation.catalog).toBe(updated));
});

test("the first workbook appears on return without flashing the empty catalog", () => {
  const context = { ...toolbar(), createdId: workbook.id };
  const catalog = [workbook];
  const { result, rerender } = renderHook(
    (atHome: boolean) => useAnimatedCatalog(catalog, atHome),
    {
      initialProps: false,
      wrapper: ({ children }) => (
        <AccountToolbarContext value={context}>
          {children}
        </AccountToolbarContext>
      ),
    },
  );
  expect(result.current.visible).toEqual([]);
  expect(result.current.showEmpty).toBe(false);
  expect(context.setCreatedId).not.toHaveBeenCalled();
  rerender(true);
  expect(result.current.visible).toBe(catalog);
  rerender(true);
  expect(context.setCreatedId).toHaveBeenCalledExactlyOnceWith();
});

test("a delayed tooltip cannot reopen after a live insertion moves its card", () => {
  const { result, rerender } = renderHook(
    (items: api.Workbook[]) => useAnimatedCatalog(items, true),
    { initialProps: [workbook] },
  );
  const pending = result.current.actionTooltip("new-share");
  rerender([{ ...workbook, id: "another" }, workbook]);
  act(pending.onOpen);
  expect(result.current.actionTooltip("new-share").open).toBe(false);
  act(result.current.actionTooltip("new-share").onOpen);
  expect(result.current.actionTooltip("new-share").open).toBe(true);
});
