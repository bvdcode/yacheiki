import {
  Alert,
  Button,
  CircularProgress,
  FormControlLabel,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { useTranslation } from "react-i18next";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import { accountActivityKey, changeAccount } from "./accountsApi";
import { mcpSettingsChannel, readMcpSettings } from "./mcpApi";

export default function McpSettings({
  userId,
  requestToken,
}: {
  userId: string;
  requestToken: string;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const key = ["mcp-settings", userId];
  const settings = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => readMcpSettings(signal),
    retry: false,
  });
  const save = useMutation({
    meta: { errorTitle: "mcp.saveError" },
    mutationFn: (enabled: boolean) =>
      changeAccount("/api/auth/mcp", requestToken, "PUT", { enabled }),
    onSuccess: async () => {
      const updates = new BroadcastChannel(mcpSettingsChannel);
      updates.postMessage(null);
      updates.close();
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: accountActivityKey(userId) }),
      ]);
    },
  });
  const copy = useMutation({
    mutationFn: (endpoint: string) => navigator.clipboard.writeText(endpoint),
    onSuccess: () => {
      enqueueSnackbar(t("mcp.copied"));
    },
    onError: () => {
      enqueueSnackbar(t("mcp.copyError"));
    },
  });

  if (settings.isError) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" onClick={() => void settings.refetch()}>
            {t("common.retry")}
          </Button>
        }
      >
        {apiErrorMessage(settings.error, t)}
      </Alert>
    );
  }
  const data = settings.data;
  if (!data) {
    return <CircularProgress size={24} aria-label={t("common.loading")} />;
  }
  return (
    <Stack spacing={1}>
      <FormControlLabel
        label={t("mcp.enable")}
        labelPlacement="start"
        sx={{ m: 0, justifyContent: "space-between" }}
        control={
          <Switch
            checked={save.isPending ? save.variables : data.enabled}
            disabled={save.isPending}
            onChange={(_, enabled) => save.mutate(enabled)}
          />
        }
      />
      <Stack
        direction={{ xs: "column", sm: "row" }}
        sx={{
          justifyContent: "space-between",
          alignItems: { sm: "center" },
          gap: 1,
        }}
      >
        <Stack sx={{ minWidth: 0 }}>
          <Typography>{t("mcp.endpoint")}</Typography>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ overflowWrap: "anywhere" }}
          >
            <bdi dir="ltr">{data.endpoint}</bdi>
          </Typography>
        </Stack>
        <Button
          onClick={() => copy.mutate(data.endpoint)}
          loading={copy.isPending}
          sx={{ flexShrink: 0, alignSelf: { xs: "flex-end", sm: "auto" } }}
        >
          {t("mcp.copy")}
        </Button>
      </Stack>
    </Stack>
  );
}
