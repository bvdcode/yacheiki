import russian from "./openCalc.ru.json";
import { usePendingEdits } from "./usePendingEdits";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import {
  Alert,
  Box,
  CircularProgress,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import { useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import type { AccountPage } from "../accounts/AccountPageLayout";
import { AccountToolbarContext } from "../accounts/accountToolbarContext";
import usePageTitle from "../../shared/usePageTitle";
import { exportWorkbook, type Editor } from "./openCalc";
import { synchronize, type SyncState } from "./workbookSync";
import type { Workbook } from "./documentsApi";

export default function WorkbookPage({ session }: AccountPage) {
  const { id } = useParams();
  const [token] = useState(session.requestToken);
  const toolbar = useContext(AccountToolbarContext)?.toolbar;
  const { t, i18n } = useTranslation();
  const [editor, setEditor] = useState<Editor>();
  const [document, setDocument] = useState<Workbook>();
  const [state, setState] = useState<SyncState>("loading");
  const [frame, setFrame] = useState<HTMLIFrameElement | null>(null);
  usePendingEdits(editor, state);
  usePageTitle(document?.title);
  useEffect(() => {
    if (!frame) {
      return;
    }
    let attempts = 0;
    const timer = window.setInterval(() => {
      const win = frame.contentWindow;
      const engine = win?.opencalcEditor;
      if (
        engine &&
        win.document
          .getElementById("tb-status")
          ?.textContent?.startsWith("engine v")
      ) {
        window.clearInterval(timer);
        win.document.querySelector(".bottom-status")?.remove();
        win.document.getElementById("tb-status")?.setAttribute("hidden", "");
        engine.setMessages("ru", russian);
        setEditor(engine);
      } else if (++attempts >= 300) {
        window.clearInterval(timer);
        setState("error");
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [frame]);

  useEffect(() => {
    if (editor && id) {
      return synchronize(editor, id, token, setState, setDocument);
    }
  }, [editor, id, token]);

  useEffect(() => {
    editor?.setLocale(i18n.language);
  }, [editor, i18n.language]);
  const failed = state === "error" || state === "denied";
  const label =
    document && !document.canEdit ? t("docs.read") : t("docs." + state);
  return (
    <>
      {toolbar &&
        document &&
        createPortal(
          <Stack
            direction="row"
            spacing={1}
            sx={{ pl: 1, alignItems: "center" }}
          >
            <Typography noWrap sx={{ flex: 1, fontWeight: 700 }}>
              {document.title}
            </Typography>
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              role="status"
            >
              {label}
            </Typography>
            <Tooltip title={t("docs.download")}>
              <IconButton
                aria-label={t("docs.download")}
                onClick={() => {
                  if (editor) {
                    exportWorkbook(editor.wasmApi(), document.title);
                  }
                }}
              >
                <DownloadRounded />
              </IconButton>
            </Tooltip>
          </Stack>,
          toolbar,
        )}
      {(failed || state === "offline") && (
        <Alert severity={failed ? "error" : "warning"}>
          {t("docs." + state)}
        </Alert>
      )}
      <Box sx={{ flex: 1, minHeight: 0, position: "relative" }}>
        {!document && !failed && (
          <Box sx={{ display: "grid", height: "100%", placeItems: "center" }}>
            <CircularProgress />
          </Box>
        )}
        <Box
          component="iframe"
          ref={setFrame}
          title={t("docs.editor")}
          src="/opencalc/editor.html?mode=embedded"
          sx={{
            width: "100%",
            height: "100%",
            border: 0,
            position: "absolute",
            inset: 0,
            visibility: document && state !== "denied" ? "visible" : "hidden",
          }}
        />
      </Box>
    </>
  );
}
