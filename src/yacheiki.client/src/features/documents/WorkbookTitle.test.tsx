import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import "../../shared/i18n";
import * as api from "./documentsApi";
import WorkbookTitle from "./WorkbookTitle";

const workbook: api.Workbook = {
  id: "book",
  title: "Budget",
  revision: 0,
  owner: "owner",
  isOwner: true,
  canEdit: true,
  modified: "",
};

function renderTitle(isOwner: boolean, onRenamed?: (title: string) => void) {
  const write = vi.spyOn(api, "write").mockResolvedValue(new Response());
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <WorkbookTitle
          workbook={{ ...workbook, isOwner }}
          token=""
          onRenamed={onRenamed}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return write;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("double-clicking a card title edits it and Enter saves a single name", async () => {
  const write = renderTitle(true);
  const name = screen.getByText(workbook.title);
  fireEvent.click(name, { detail: 1 });
  fireEvent.click(name, { detail: 2 });
  fireEvent.doubleClick(name);
  const field = screen.getByRole("textbox");
  expect(field).toBeInstanceOf(HTMLTextAreaElement);
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: "  New\nbudget  " } });
  fireEvent.keyDown(field, { key: "Enter" });
  await waitFor(() =>
    expect(write).toHaveBeenCalledWith(
      "/api/documents/book",
      "",
      { title: "New budget" },
      "PUT",
    ),
  );
  expect(write).toHaveBeenCalledTimes(1);
});

test("Escape, blank and unchanged names leave the original title intact", () => {
  const write = renderTitle(true);
  for (const value of ["Cancelled", " ", " Budget "]) {
    fireEvent.click(screen.getByRole("button"));
    const field = screen.getByRole("textbox");
    fireEvent.change(field, { target: { value } });
    fireEvent.keyDown(field, {
      key: value === "Cancelled" ? "Escape" : "Enter",
    });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("link").textContent).toBe(workbook.title);
  }
  expect(write).not.toHaveBeenCalled();
});

test("leaving the header input saves the new name", async () => {
  const renamed = vi.fn();
  renderTitle(true, renamed);
  fireEvent.click(screen.getByRole("button"));
  const field = screen.getByRole("textbox");
  expect(field).toBeInstanceOf(HTMLInputElement);
  fireEvent.change(field, { target: { value: "  Итоги  " } });
  fireEvent.blur(field);
  await waitFor(() => expect(renamed).toHaveBeenCalledWith("Итоги"));
});

test("a collaborator with write access cannot rename the workbook", () => {
  renderTitle(false);
  fireEvent.doubleClick(screen.getByText(workbook.title));
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("link").getAttribute("href")).toBe("/documents/book");
});
