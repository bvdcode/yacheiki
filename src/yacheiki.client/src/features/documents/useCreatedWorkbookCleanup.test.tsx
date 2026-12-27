import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import * as api from "./documentsApi";
import { useCreatedWorkbookCleanup } from "./useCreatedWorkbookCleanup";
import { createWorkbookStore } from "./workbookStore";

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

function wrapper(query: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <StrictMode>
      <QueryClientProvider client={query}>{children}</QueryClientProvider>
    </StrictMode>
  );
}

function storeWithWorkbook() {
  const store = createWorkbookStore();
  store.setState({
    document: workbook,
    status: "saved",
    connection: "online",
    snapshotRevision: 0,
  });
  return store;
}

test("removes an untouched blank workbook after leaving it", async () => {
  const query = new QueryClient();
  const store = storeWithWorkbook();
  const remove = vi.spyOn(api, "write").mockResolvedValue(new Response());
  const setCreatedId = vi.fn();
  query.setQueryData<api.Workbook[]>(api.documentsKey, [workbook]);

  const { unmount } = renderHook(
    () =>
      useCreatedWorkbookCleanup({
        id: workbook.id,
        createdId: workbook.id,
        createdBlank: true,
        store,
        token: "token",
        setCreatedId,
      }),
    { wrapper: wrapper(query) },
  );

  unmount();

  await waitFor(() => expect(remove).toHaveBeenCalledOnce());
  expect(remove).toHaveBeenCalledWith(
    "/api/documents/new",
    "token",
    undefined,
    "DELETE",
  );
  expect(query.getQueryData(api.documentsKey)).toEqual([]);
  expect(setCreatedId).toHaveBeenCalledExactlyOnceWith();
});

test("keeps imported workbooks", async () => {
  const query = new QueryClient();
  const store = storeWithWorkbook();
  const remove = vi.spyOn(api, "write").mockResolvedValue(new Response());
  query.setQueryData<api.Workbook[]>(api.documentsKey, [workbook]);

  const { unmount } = renderHook(
    () =>
      useCreatedWorkbookCleanup({
        id: workbook.id,
        createdId: workbook.id,
        createdBlank: false,
        store,
        token: "token",
      }),
    { wrapper: wrapper(query) },
  );

  unmount();
  await new Promise((resolve) => window.setTimeout(resolve, 0));

  expect(remove).not.toHaveBeenCalled();
  expect(query.getQueryData(api.documentsKey)).toEqual([workbook]);
});

test("keeps a blank workbook after an edit", async () => {
  const query = new QueryClient();
  const store = storeWithWorkbook();
  const remove = vi.spyOn(api, "write").mockResolvedValue(new Response());
  query.setQueryData<api.Workbook[]>(api.documentsKey, [workbook]);

  const { result, unmount } = renderHook(
    () =>
      useCreatedWorkbookCleanup({
        id: workbook.id,
        createdId: workbook.id,
        createdBlank: true,
        store,
        token: "token",
      }),
    { wrapper: wrapper(query) },
  );

  result.current.markChanged();
  unmount();
  await new Promise((resolve) => window.setTimeout(resolve, 0));

  expect(remove).not.toHaveBeenCalled();
  expect(query.getQueryData(api.documentsKey)).toEqual([workbook]);
});
