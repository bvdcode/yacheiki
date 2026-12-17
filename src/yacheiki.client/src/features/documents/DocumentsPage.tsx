import FileUploadOutlined from "@mui/icons-material/FileUploadOutlined";
import { useWorkbookCreation } from "./useWorkbookCreation";
import WorkbookTitle from "./WorkbookTitle";
import SharingDialog from "./SharingDialog";
import AddRounded from "@mui/icons-material/AddRounded";
import GridOnRounded from "@mui/icons-material/GridOnRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import ShareOutlined from "@mui/icons-material/ShareOutlined";
import SearchRounded from "@mui/icons-material/SearchRounded";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Fab,
  IconButton,
  InputAdornment,
  List,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  type Theme,
} from "@mui/material";
import { useContext, useEffect, useState, ViewTransition } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useMatch } from "react-router-dom";
import type { AccountPage } from "../accounts/AccountPageLayout";
import { AccountToolbarContext } from "../accounts/accountToolbarContext";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import usePageTitle from "../../shared/usePageTitle";
import type { Workbook } from "./documentsApi";
import { cardActions, workbookCard } from "./workbookCardStyles";
import { useWorkbookCatalog } from "./useWorkbookCatalog";
import { useWorkbookSearch } from "./useWorkbookSearch";
import { cardTransition, useAnimatedCatalog } from "./useAnimatedCatalog";
import "./workbookGrid.css";

export default function DocumentsPage({ session, user }: AccountPage) {
  const { t, i18n } = useTranslation();
  usePageTitle(t("docs.title"));
  const actions = useContext(AccountToolbarContext)?.actions;
  const atHome = !!useMatch("/");
  const token = session.requestToken;
  const compact = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));
  const [sharing, setSharing] = useState<Workbook | null>(null);
  const { docs, deletion, setDeleteId, deleteTarget } = useWorkbookCatalog(
    user.id,
    token,
  );
  const creation = useWorkbookCreation(token, docs.data);
  const resetCreation = creation.reset;
  useEffect(() => {
    if (atHome) {
      resetCreation();
    }
  }, [atHome, resetCreation]);

  const { visible, actionTooltip, showEmpty, gridRef, transitionName } =
    useAnimatedCatalog(creation.catalog, atHome);
  const { rows, search, setSearch, searchInput } = useWorkbookSearch(
    visible,
    atHome,
  );
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <Box inert={!atHome} sx={{ overflowY: "auto", flex: 1 }}>
      {actions &&
        createPortal(
          <Tooltip title={t("docs.import")}>
            <IconButton
              aria-label={t("docs.import")}
              onClick={creation.open}
              loading={creation.importing}
              disabled={creation.creating}
              inert={!atHome}
            >
              <FileUploadOutlined />
            </IconButton>
          </Tooltip>,
          actions,
        )}
      <Container maxWidth="xl" sx={{ pt: 3, pb: 13 }}>
        <Stack spacing={2}>
          <TextField
            inputRef={searchInput}
            size="small"
            sx={{
              "& input::placeholder": { color: "text.secondary", opacity: 1 },
            }}
            placeholder={t(compact ? "docs.searchShort" : "docs.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            slotProps={{
              htmlInput: { "aria-label": t("docs.search") },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded />
                  </InputAdornment>
                ),
              },
            }}
          />
          {creation.errorKey && (
            <Alert severity="error" onClose={creation.reset}>
              {t(creation.errorKey)}
            </Alert>
          )}
          {docs.isError && (
            <Alert severity="error">{apiErrorMessage(docs.error, t)}</Alert>
          )}
          {docs.isPending && <Typography>{t("common.loading")}</Typography>}
          {rows && (
            <List
              ref={gridRef}
              disablePadding
              sx={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fill, minmax(min(100%, 16.75rem), 1fr))",
                gap: 2,
              }}
            >
              {rows.length === 0 && showEmpty && (
                <ViewTransition default={cardTransition}>
                  <Paper
                    component="li"
                    variant="outlined"
                    sx={{ gridColumn: "1 / -1", p: 6, textAlign: "center" }}
                  >
                    <GridOnRounded color="primary" sx={{ fontSize: 44 }} />
                    <Typography variant="h6" sx={{ mt: 2 }}>
                      {t(search ? "docs.noResults" : "docs.empty")}
                    </Typography>
                  </Paper>
                </ViewTransition>
              )}
              {rows.map((d, index) => (
                <ViewTransition
                  key={d.id}
                  name={transitionName(d.id, index)}
                  default={cardTransition}
                >
                  <Card component="li" variant="outlined" sx={workbookCard}>
                    <Stack
                      direction="row"
                      sx={{ alignItems: "center", gap: 1.5, minHeight: "3rem" }}
                    >
                      <Avatar
                        variant="rounded"
                        sx={{
                          bgcolor: "action.selected",
                          color: "primary.main",
                        }}
                      >
                        <GridOnRounded />
                      </Avatar>
                      <WorkbookTitle workbook={d} token={token} />
                    </Stack>
                    <Stack
                      direction="row"
                      sx={{ alignItems: "center", gap: 1 }}
                    >
                      <Stack
                        sx={{ minWidth: 0, flex: 1, color: "text.secondary" }}
                      >
                        <Typography variant="body2" noWrap title={d.owner}>
                          {d.owner}
                        </Typography>
                        <Typography
                          component="time"
                          dateTime={d.modified}
                          variant="caption"
                          noWrap
                        >
                          {date.format(new Date(d.modified))}
                        </Typography>
                      </Stack>
                      {!d.isOwner && (
                        <Chip
                          size="small"
                          label={t(d.canEdit ? "docs.edit" : "docs.read")}
                        />
                      )}
                      {d.isOwner && (
                        <Stack direction="row" sx={cardActions}>
                          <Tooltip
                            title={t("docs.share")}
                            {...actionTooltip(d.id + "-share")}
                          >
                            <IconButton
                              aria-label={t("docs.share")}
                              onClick={() => setSharing(d)}
                            >
                              <ShareOutlined />
                            </IconButton>
                          </Tooltip>
                          <Tooltip
                            title={t("docs.delete")}
                            {...actionTooltip(d.id + "-delete")}
                          >
                            <IconButton
                              aria-label={t("docs.delete")}
                              onClick={() => setDeleteId(d.id)}
                              sx={{ "&:hover": { color: "error.main" } }}
                            >
                              <DeleteOutlineRounded />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      )}
                    </Stack>
                  </Card>
                </ViewTransition>
              ))}
            </List>
          )}
        </Stack>
      </Container>
      <input {...creation.input} />
      <Fab
        color="primary"
        aria-label={t("docs.new")}
        onClick={creation.create}
        disabled={creation.opening}
        sx={(theme) => ({
          position: "fixed",
          bottom: theme.spacing(3),
          right: theme.spacing(3),
        })}
      >
        {creation.creating ? <CircularProgress size={24} /> : <AddRounded />}
      </Fab>
      {sharing && (
        <SharingDialog
          sharing={sharing}
          userId={user.id}
          token={token}
          close={() => setSharing(null)}
        />
      )}
      {deleteTarget && (
        <Dialog
          open
          role="alertdialog"
          maxWidth="xs"
          fullWidth
          aria-describedby="delete-workbook-name"
          onClose={() => {
            if (!deletion.isPending) {
              setDeleteId(undefined);
            }
          }}
        >
          <DialogTitle>{t("docs.confirmDelete")}</DialogTitle>
          <DialogContent>
            <DialogContentText
              id="delete-workbook-name"
              sx={{ overflowWrap: "anywhere" }}
            >
              {deleteTarget.title}
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button
              autoFocus
              disabled={deletion.isPending}
              onClick={() => setDeleteId(undefined)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              color="error"
              variant="contained"
              loading={deletion.isPending}
              onClick={() => deletion.mutate(deleteTarget.id)}
            >
              {t("docs.delete")}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Box>
  );
}
