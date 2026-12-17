import { useMediaQuery } from "@mui/material";
import {
  addTransitionType,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { AccountToolbarContext } from "../accounts/accountToolbarContext";
import type { Workbook } from "./documentsApi";

export const cardTransition = { default: "none", catalog: "workbook-card" };

export function useAnimatedCatalog(
  catalog: Workbook[] | undefined,
  atHome: boolean,
) {
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const toolbar = useContext(AccountToolbarContext);
  const createdId = toolbar?.createdId;
  const setCreatedId = toolbar?.setCreatedId;
  const [columns, setColumns] = useState(1);
  const gridRef = useCallback((grid: HTMLUListElement | null) => {
    if (!grid) {
      return;
    }
    const measure = () =>
      setColumns(getComputedStyle(grid).gridTemplateColumns.split(" ").length);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);
  const [visible, setVisible] = useState(() =>
    createdId
      ? (catalog?.filter((item) => item.id !== createdId) ?? [])
      : catalog,
  );
  useEffect(() => {
    if (!atHome || !catalog || catalog === visible) {
      return;
    }
    startTransition(() => {
      if (
        !reduceMotion &&
        visible &&
        (visible.length !== catalog.length ||
          visible.some((item, index) => item.id !== catalog[index].id))
      ) {
        addTransitionType("catalog");
      }
      setVisible(catalog);
      if (createdId) {
        setCreatedId?.();
      }
    });
  }, [atHome, catalog, createdId, reduceMotion, setCreatedId, visible]);

  // A view transition can intercept mouseleave while an action tooltip is opening.
  const [tooltip, setTooltip] = useState<{ key: string; items?: Workbook[] }>();
  function actionTooltip(key: string) {
    return {
      open: tooltip?.key === key && tooltip.items === visible,
      onOpen: () => setTooltip({ key, items: visible }),
      onClose: () =>
        setTooltip((current) => (current?.key === key ? undefined : current)),
    };
  }

  function transitionName(id: string, index: number) {
    // Rows wrap at opposite edges. Only slide between cells in the same row or a single column.
    const row = columns === 1 ? 0 : Math.floor(index / columns);
    return `workbook-${id}-${row}`;
  }
  return {
    visible: reduceMotion ? catalog : visible,
    actionTooltip,
    showEmpty: !createdId || visible === catalog,
    gridRef,
    transitionName,
  };
}
