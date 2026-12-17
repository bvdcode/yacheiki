import { createContext } from "react";

export const AccountToolbarContext = createContext<{
  toolbar: HTMLDivElement | null;
  setGuard: (value: { confirm: () => boolean } | null) => void;
} | null>(null);
