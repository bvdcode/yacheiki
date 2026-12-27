import RemoveCircleOutlineRounded from "@mui/icons-material/RemoveCircleOutlineRounded";
import ContentCopyOutlined from "@mui/icons-material/ContentCopyOutlined";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
  Tooltip,
} from "@mui/material";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import { ApiError, readJson } from "../../shared/apiRequest";
import {
  documentsKey,
  path,
  read,
  write,
  sharedLink,
  type SharedLinks,
  type Workbook,
  type Member,
} from "./documentsApi";

export default function SharingDialog({
  sharing,
  token,
  userId,
  close,
}: {
  sharing: Workbook;
  token: string;
  userId: string;
  close: () => void;
}) {
  const { t } = useTranslation();
  const [username, setUsername] = useState("");
  const [editable, setEditable] = useState(true);
  const [links, setLinks] = useState<SharedLinks>({ view: null, edit: null });
  const memberUrl = path + "/" + sharing.id + "/members";
  const members = useQuery({
    queryKey: [...documentsKey, userId, memberUrl],
    queryFn: ({ signal }) => read<Member[]>(memberUrl, signal),
  });
  const access = useMutation({
    mutationFn: (input: { username: string; canEdit: boolean | null }) =>
      write(memberUrl, token, input, "PUT"),
    onSuccess: () => {
      setUsername("");
      void members.refetch();
    },
  });
  useEffect(() => {
    void read<SharedLinks>(`${path}/${sharing.id}/links`).then(setLinks);
  }, [sharing.id]);
  const changeLink = useMutation({
    mutationFn: async ({
      mode,
      enabled,
    }: {
      mode: "view" | "edit";
      enabled: boolean;
    }) => {
      const response = await write(
        `${path}/${sharing.id}/links/${mode}`,
        token,
        undefined,
        enabled ? "POST" : "DELETE",
      );
      return readJson<SharedLinks>(response);
    },
    onSuccess: setLinks,
  });
  const userNotFound =
    access.error instanceof ApiError && access.error.status === 404;
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={close}>
      <DialogTitle
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.5,
          whiteSpace: "nowrap",
        }}
      >
        {t("docs.shareTitle")}
        <Divider component="span" orientation="vertical" flexItem />
        <Typography
          component="span"
          variant="inherit"
          noWrap
          title={sharing.title}
        >
          {sharing.title}
        </Typography>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Stack
            component="form"
            direction={{ xs: "column", sm: "row" }}
            sx={{ gap: 1 }}
            onSubmit={(e) => {
              e.preventDefault();
              access.mutate({ username: username.trim(), canEdit: editable });
            }}
          >
            <TextField
              label={t("auth.username")}
              value={username}
              onChange={(e) => {
                access.reset();
                setUsername(e.target.value);
              }}
              size="small"
              required
              error={userNotFound}
              helperText={userNotFound ? t("docs.userNotFound") : undefined}
              sx={{ flex: 1 }}
            />
            <TextField
              select
              size="small"
              value={String(editable)}
              onChange={(e) => setEditable(e.target.value === "true")}
              label={t("docs.permission")}
              sx={{ minWidth: 140 }}
            >
              <MenuItem value="true">{t("docs.edit")}</MenuItem>
              <MenuItem value="false">{t("docs.read")}</MenuItem>
            </TextField>
            <Button
              variant="contained"
              type="submit"
              disabled={!username.trim()}
              loading={access.isPending}
            >
              {t("common.apply")}
            </Button>
          </Stack>
          {access.error && !userNotFound && (
            <Alert severity="error">{apiErrorMessage(access.error, t)}</Alert>
          )}
          {members.error && (
            <Alert severity="error">{apiErrorMessage(members.error, t)}</Alert>
          )}
          <Divider />
          {members.data?.map((m) => (
            <Stack
              key={m.id}
              direction="row"
              sx={{ alignItems: "center" }}
              spacing={1}
            >
              <Typography noWrap sx={{ flex: 1 }}>
                {m.username}
              </Typography>
              <Button
                disabled={access.isPending}
                onClick={() =>
                  access.mutate({ username: m.username, canEdit: !m.canEdit })
                }
              >
                {t(m.canEdit ? "docs.edit" : "docs.read")}
              </Button>
              <IconButton
                aria-label={t("docs.revoke")}
                disabled={access.isPending}
                onClick={() =>
                  access.mutate({ username: m.username, canEdit: null })
                }
              >
                <RemoveCircleOutlineRounded />
              </IconButton>
            </Stack>
          ))}
          <Divider />
          <Typography variant="subtitle2">{t("docs.linkAccess")}</Typography>
          {(["view", "edit"] as const).map((mode) => {
            const link = links[mode];
            const label = t(`docs.linkMode.${mode}`);
            return (
              <Stack
                key={mode}
                direction="row"
                sx={{ alignItems: "center" }}
                spacing={1}
              >
                <Typography sx={{ flex: 1 }}>{label}</Typography>
                {link ? (
                  <>
                    <Tooltip title={t("docs.copyLink", { mode: label })}>
                      <IconButton
                        aria-label={t("docs.copyLink", { mode: label })}
                        onClick={() =>
                          void navigator.clipboard.writeText(
                            sharedLink(sharing.id, link),
                          )
                        }
                      >
                        <ContentCopyOutlined fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={t("docs.replaceLink", { mode: label })}>
                      <IconButton
                        aria-label={t("docs.replaceLink", { mode: label })}
                        onClick={() =>
                          changeLink.mutate({ mode, enabled: true })
                        }
                      >
                        <RefreshRounded fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={t("docs.revokeLink", { mode: label })}>
                      <IconButton
                        aria-label={t("docs.revokeLink", { mode: label })}
                        onClick={() =>
                          changeLink.mutate({ mode, enabled: false })
                        }
                      >
                        <RemoveCircleOutlineRounded fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </>
                ) : (
                  <Button
                    onClick={() => changeLink.mutate({ mode, enabled: true })}
                  >
                    {t("docs.createLink")}
                  </Button>
                )}
              </Stack>
            );
          })}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>{t("common.close")}</Button>
      </DialogActions>
    </Dialog>
  );
}
