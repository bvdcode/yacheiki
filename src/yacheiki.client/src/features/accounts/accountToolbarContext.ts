import { createContext } from "react";

export type WorkbookGuard = {
  hasPending: () => boolean;
  confirm: () => Promise<boolean>;
};

export const AccountToolbarContext = createContext<{
  actions: HTMLDivElement | null;
  createdId?: string;
  setCreatedId: (id?: string) => void;
  setSheet: (element: HTMLElement | null) => void;
  setGuard: (value: WorkbookGuard | null) => void;
} | null>(null);
