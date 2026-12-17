import { useEffect, useRef, useState } from "react";
import type { Workbook } from "./documentsApi";

export function useWorkbookSearch(
  catalog: Workbook[] | undefined,
  atHome: boolean,
) {
  const [search, setSearch] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!atHome) {
      return;
    }
    function focusSearch(event: KeyboardEvent) {
      const input = searchInput.current;
      if (
        !input ||
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey === event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        (event.key.toLowerCase() !== "f" && event.code !== "KeyF") ||
        input.closest('[aria-hidden="true"], [inert]')
      ) {
        return;
      }
      event.preventDefault();
      input.focus();
      input.select();
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, [atHome]);

  const term = search.trim().toLocaleLowerCase();
  const rows = catalog?.filter((d) =>
    [d.title, d.owner].some((s) => s.toLocaleLowerCase().includes(term)),
  );
  return { rows, search, setSearch, searchInput };
}
