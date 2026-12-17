import { createContext } from "react";

export const AccountToolbarContext = createContext<{
  actions: HTMLDivElement | null;
  createdId?: string;
  setCreatedId: (id?: string) => void;
  setSheet: (element: HTMLElement | null) => void;
  setGuard: (value: { confirm: () => boolean } | null) => void;
} | null>(null);
