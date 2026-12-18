import EditOutlined from "@mui/icons-material/EditOutlined";
import {
  Box,
  CircularProgress,
  IconButton,
  InputBase,
  Stack,
  Typography,
} from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import {
  documentsKey,
  path,
  titleMaxLength,
  write,
  type Workbook,
} from "./documentsApi";

const doubleClickDelay = 320;
const actionSize = 16;

type Props = {
  workbook: Workbook;
  token: string;
  saving?: boolean;
  onRenamed?: (title: string) => void;
};

export default function WorkbookTitle({
  workbook,
  token,
  saving,
  onRenamed,
}: Props) {
  const { t } = useTranslation();
  const query = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const openTimer = useRef<number>(undefined);
  const inHeader = !!onRenamed;
  const url = "/documents/" + workbook.id;
  const rename = useMutation({
    meta: { errorTitle: "docs.renameError" },
    mutationFn: (title: string) =>
      write(path + "/" + workbook.id, token, { title }, "PUT"),
    onSuccess: (_, title) => {
      onRenamed?.(title);
      void query.invalidateQueries({ queryKey: documentsKey });
    },
  });
  const canRename = workbook.isOwner && !rename.isPending;
  const showAction = workbook.isOwner || (inHeader && workbook.canEdit);
  const busy = saving || rename.isPending;

  useEffect(() => () => window.clearTimeout(openTimer.current), []);

  function begin() {
    window.clearTimeout(openTimer.current);
    if (canRename) {
      setEditing(true);
    }
  }

  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (
      !canRename ||
      event.target === event.currentTarget ||
      !event.detail ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    event.preventDefault();
    window.clearTimeout(openTimer.current);
    if (event.detail === 1) {
      openTimer.current = window.setTimeout(
        () => void navigate(url),
        doubleClickDelay,
      );
    }
  }

  const name = (
    <Box
      component="span"
      data-workbook-name=""
      onDoubleClick={begin}
      sx={{
        position: "relative",
        display: inHeader ? "inline" : "block",
        userSelect: canRename ? "none" : undefined,
        cursor: inHeader && canRename ? "text" : undefined,
      }}
    >
      {workbook.title}
    </Box>
  );

  return (
    <Stack
      component="span"
      slot={inHeader ? "title" : undefined}
      direction="row"
      sx={{
        alignItems: "center",
        boxSizing: "border-box",
        minWidth: "min(100%, 9ch)",
        gap: 0.5,
        width: editing && !inHeader ? "100%" : "fit-content",
        maxWidth: inHeader ? undefined : "100%",
        px: inHeader ? 0.5 : 0,
        ...(inHeader &&
          showAction && {
            "@media (min-width: 601px)": {
              paddingInlineStart: (theme) =>
                `calc(${theme.spacing(1)} + ${actionSize}px)`,
            },
          }),
        "& button, & [role=progressbar]": {
          transition: (theme) =>
            theme.transitions.create("opacity", {
              duration: theme.transitions.duration.shorter,
            }),
          "@media (prefers-reduced-motion: reduce)": { transition: "none" },
        },
        "& button": { opacity: 0, pointerEvents: "none" },
        "&:has([data-workbook-name]:hover, button:hover, button:focus-visible)":
          {
            "& button:enabled": { opacity: 1, pointerEvents: "auto" },
            "&:has(button:enabled) [role=progressbar]": { opacity: 0 },
          },
        "@media (hover: none)": {
          "& button:enabled": {
            opacity: busy ? 0 : 1,
            pointerEvents: busy ? "none" : "auto",
          },
        },
      }}
    >
      <Typography
        component="span"
        variant={inHeader ? "body2" : "body1"}
        noWrap={inHeader}
        title={workbook.title}
        sx={{
          fontWeight: inHeader ? 600 : 700,
          flexGrow: editing || inHeader ? 1 : 0,
          textAlign: inHeader ? "center" : undefined,
          minWidth: 0,
          position: editing && inHeader ? "relative" : "static",
          ...(!inHeader &&
            !editing && {
              display: "-webkit-box",
              WebkitBoxOrient: "vertical",
              WebkitLineClamp: 2,
              overflow: "hidden",
              overflowWrap: "anywhere",
            }),
        }}
      >
        {editing ? (
          <>
            {inHeader && (
              <Box component="span" sx={{ visibility: "hidden" }}>
                {workbook.title}
              </Box>
            )}
            <InputBase
              autoFocus
              multiline={!inHeader}
              maxRows={2}
              defaultValue={workbook.title}
              slotProps={{
                input: {
                  maxLength: titleMaxLength,
                  "aria-label": t("docs.name"),
                },
              }}
              onFocus={(event) => event.target.select()}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.nativeEvent.isComposing) {
                  return;
                }
                if (event.key === "Escape") {
                  setEditing(false);
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  if (
                    event.target instanceof HTMLInputElement ||
                    event.target instanceof HTMLTextAreaElement
                  ) {
                    event.target.blur();
                  }
                }
              }}
              onBlur={(event) => {
                const title = event.target.value
                  .replace(/[\r\n]+/g, " ")
                  .trim();
                setEditing(false);
                if (canRename && title && title !== workbook.title) {
                  rename.mutate(title);
                }
              }}
              sx={{
                ...(inHeader && { position: "absolute", inset: 0 }),
                display: "flex",
                p: 0,
                font: "inherit",
                letterSpacing: "inherit",
                "&::after": {
                  content: '""',
                  position: "absolute",
                  insetInline: 0,
                  bottom: 0,
                  borderBottom: 1,
                  borderColor: "primary.main",
                },
                "& input": { p: 0, height: "auto", textAlign: "inherit" },
              }}
            />
          </>
        ) : inHeader ? (
          name
        ) : (
          <Link to={url} onClick={open}>
            {name}
          </Link>
        )}
      </Typography>
      {showAction && (
        <Box
          component="span"
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
            pointerEvents: "none",
            width: actionSize,
            height: actionSize,
            flexShrink: 0,
          }}
        >
          {busy && (
            <CircularProgress
              size={actionSize}
              disableShrink
              sx={{ visibility: "var(--saving-visibility, inherit)" }}
              aria-label={t("docs.saving")}
            />
          )}
          {workbook.isOwner && (
            <IconButton
              disabled={!canRename || editing}
              size="small"
              aria-label={t("docs.rename")}
              onClick={begin}
              sx={{ position: "absolute", p: 0.5 }}
            >
              <EditOutlined sx={{ fontSize: actionSize }} />
            </IconButton>
          )}
        </Box>
      )}
    </Stack>
  );
}
