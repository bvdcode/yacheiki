import { createContext } from "react";

export type WorkbookGuard = {
  hasPending: () => boolean;
  confirm: () => Promise<boolean>;
};

export const AccountToolbarContext = createContext<{
  actions: HTMLDivElement | null;
  createdId?: string;
  createdBlank?: boolean;
  setCreatedId: (id?: string) => void;
  setCreatedBlank?: (blank: boolean) => void;
  setSheet: (element: HTMLElement | null) => void;
  setGuard: (value: WorkbookGuard | null) => void;
} | null>(null);
