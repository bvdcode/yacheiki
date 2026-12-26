import { useColorScheme } from "@mui/material/styles";
import { useContext, useEffect, useLayoutEffect } from "react";
import { useTranslation } from "react-i18next";
import { UserPreferencesContext } from "../accounts/userPreferences";
import type { mountSheet } from "./openCalcSheet";

export function useWorkbookAppearance(
  workspace: Awaited<ReturnType<typeof mountSheet>> | undefined,
  canEdit: boolean | undefined,
) {
  const { sheet, editor, controls } = workspace ?? {};
  const { mode } = useColorScheme();
  const preferences = useContext(UserPreferencesContext)?.preferences ?? {
    ribbonLabels: "captions" as const,
    scrollSpeed: "80",
  };
  const { i18n } = useTranslation();

  useLayoutEffect(() => {
    sheet?.setColorScheme(mode === "light" || mode === "dark" ? mode : "auto");
  }, [mode, sheet]);

  useLayoutEffect(() => {
    editor?.setScrollSpeed(Number(preferences.scrollSpeed) / 100);
  }, [editor, preferences.scrollSpeed]);

  useLayoutEffect(() => {
    controls?.setLabels(preferences.ribbonLabels);
  }, [controls, preferences.ribbonLabels]);

  useLayoutEffect(() => {
    if (canEdit !== undefined) {
      sheet?.toggleAttribute("data-viewer", !canEdit);
    }
  }, [sheet, canEdit]);

  useEffect(() => {
    editor?.setLocale(i18n.language);
  }, [editor, i18n.language]);
}
