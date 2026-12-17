import FileUploadOutlined from "@mui/icons-material/FileUploadOutlined";
import { importWorkbook } from "./openCalc";
import TitleDialog from "./TitleDialog";
import SharingDialog from "./SharingDialog";
import AddRounded from "@mui/icons-material/AddRounded";
import EditOutlined from "@mui/icons-material/EditOutlined";
import GridOnRounded from "@mui/icons-material/GridOnRounded";
import PersonAddAltOutlined from "@mui/icons-material/PersonAddAltOutlined";
import SearchRounded from "@mui/icons-material/SearchRounded";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Container,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import type { AccountPage } from "../accounts/AccountPageLayout";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import usePageTitle from "../../shared/usePageTitle";
import { documentsKey, path, read, write, type Workbook } from "./documentsApi";
import { subscribe } from "./live";

export default function DocumentsPage({ session, user }: AccountPage) {
  const { t, i18n } = useTranslation();
  usePageTitle(t("docs.title"));
  const query = useQueryClient();
  const navigate = useNavigate();
  const token = session.requestToken;
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Workbook | "new" | null>(null);
  const [sharing, setSharing] = useState<Workbook | null>(null);
  const docs = useQuery({
    queryKey: [...documentsKey, user.id],
    queryFn: ({ signal }) => read<Workbook[]>(path, signal),
  });
  useEffect(
    () =>
      subscribe(
        () => void query.invalidateQueries({ queryKey: documentsKey }),
        (id, revision, modified) => {
          query.setQueryData<Workbook[]>(
            [...documentsKey, user.id],
            (items) => {
              const current = items?.find((item) => item.id === id);
              if (!items || !current || current.revision >= revision) {
                return items;
              }
              return items
                .map((item) =>
                  item.id === id ? { ...item, modified, revision } : item,
                )
                .sort(
                  (a, b) => Date.parse(b.modified) - Date.parse(a.modified),
                );
            },
          );
        },
      ),
    [query, user.id],
  );
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const snapshot = await importWorkbook(file);
      const title =
        file.name
          .replace(/\.xlsx$/i, "")
          .trim()
          .slice(0, 200) || t("docs.untitled");
      const response = await write(path, token, { title, snapshot });
      const result: { id: string } = await response.json();
      return result;
    },
    onSuccess: ({ id }) => {
      void query.invalidateQueries({ queryKey: documentsKey });
      void navigate("/documents/" + id);
    },
  });
  const rows = docs.data?.filter((d) =>
    [d.title, d.owner].some((s) =>
      s.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
    ),
  );
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  function create() {
    setEditing("new");
  }
  return (
    <Box sx={{ overflowY: "auto", flex: 1 }}>
      <Container maxWidth="lg" sx={{ py: { xs: 3, md: 6 } }}>
        <Stack spacing={3}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            sx={{ gap: 2, alignItems: { sm: "center" } }}
          >
            <Typography variant="h4" component="h1" sx={{ flex: 1 }}>
              {t("docs.title")}
            </Typography>
            <Button
              component="label"
              variant="outlined"
              size="large"
              startIcon={<FileUploadOutlined />}
              loading={upload.isPending}
            >
              {t("docs.import")}
              <input
                hidden
                type="file"
                accept=".xlsx"
                onChange={(e) => {
                  const file = e.target.files?.item(0);
                  e.target.value = "";
                  if (file) {
                    upload.mutate(file);
                  }
                }}
              />
            </Button>
            <Button
              variant="contained"
              size="large"
              startIcon={<AddRounded />}
              onClick={create}
            >
              {t("docs.new")}
            </Button>
          </Stack>
          {upload.error && (
            <Alert severity="error" onClose={upload.reset}>
              {t("docs.importError")}
            </Alert>
          )}
          {docs.isError && (
            <Alert severity="error">{apiErrorMessage(docs.error, t)}</Alert>
          )}
          {docs.isPending && <Typography>{t("common.loading")}</Typography>}
          {docs.data && docs.data.length > 0 && (
            <TextField
              size="small"
              placeholder={t("docs.search")}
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
          )}
          {rows && (
            <Paper variant="outlined" sx={{ overflow: "hidden" }}>
              {rows.length === 0 ? (
                <Stack
                  sx={{
                    alignItems: "center",
                    p: 6,
                    gap: 2,
                    textAlign: "center",
                  }}
                >
                  <GridOnRounded color="primary" sx={{ fontSize: 44 }} />
                  <Typography variant="h6">
                    {t(search ? "docs.noResults" : "docs.empty")}
                  </Typography>
                </Stack>
              ) : (
                <List disablePadding>
                  {rows.map((d, index) => (
                    <ListItem
                      key={d.id}
                      disablePadding
                      divider={index < rows.length - 1}
                      sx={{ pr: 1 }}
                    >
                      <ListItemButton
                        component={Link}
                        to={"/documents/" + d.id}
                        sx={{ minWidth: 0, gap: 1.5, py: 1.6 }}
                      >
                        <Avatar
                          variant="rounded"
                          sx={{
                            bgcolor: "primary.main",
                            color: "primary.contrastText",
                            display: { xs: "none", sm: "flex" },
                          }}
                        >
                          <GridOnRounded />
                        </Avatar>
                        <ListItemText
                          slotProps={{
                            primary: { noWrap: true, sx: { fontWeight: 700 } },
                            secondary: { noWrap: true },
                          }}
                          primary={d.title}
                          secondary={
                            d.owner + " · " + date.format(new Date(d.modified))
                          }
                        />
                        {!d.isOwner && (
                          <Chip
                            size="small"
                            label={t(d.canEdit ? "docs.edit" : "docs.read")}
                          />
                        )}
                      </ListItemButton>
                      {d.isOwner && (
                        <>
                          <Tooltip title={t("docs.rename")}>
                            <IconButton
                              aria-label={t("docs.rename")}
                              onClick={() => {
                                setEditing(d);
                              }}
                            >
                              <EditOutlined />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title={t("docs.share")}>
                            <IconButton
                              aria-label={t("docs.share")}
                              onClick={() => {
                                setSharing(d);
                              }}
                            >
                              <PersonAddAltOutlined />
                            </IconButton>
                          </Tooltip>
                        </>
                      )}
                    </ListItem>
                  ))}
                </List>
              )}
            </Paper>
          )}
        </Stack>
      </Container>
      {editing && (
        <TitleDialog
          editing={editing}
          token={token}
          close={() => setEditing(null)}
        />
      )}
      {sharing && (
        <SharingDialog
          sharing={sharing}
          userId={user.id}
          token={token}
          close={() => setSharing(null)}
        />
      )}
    </Box>
  );
}
