import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import "../../shared/i18n";
import * as api from "./documentsApi";
import { useWorkbookCreation } from "./useWorkbookCreation";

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
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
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
  const updated = [
    {
      id: "new",
      title: "Happy Otter",
      owner: "owner",
      isOwner: true,
      canEdit: true,
      modified: "",
      revision: 0,
    },
  ];
  rerender(updated);
  expect(result.current.creation.catalog).toBe(initial);
  complete(Response.json({ id: "new" }));
  await waitFor(() => expect(result.current.path).toBe("/documents/new"));
  expect(result.current.creation.catalog).toBe(initial);
  act(() => result.current.creation.reset());
  await waitFor(() => expect(result.current.creation.catalog).toBe(updated));
});
