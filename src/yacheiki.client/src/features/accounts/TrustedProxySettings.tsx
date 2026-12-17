import {
  Alert,
  Button,
  CircularProgress,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import { ApiError, fetchApi } from "../../shared/apiRequest";
import { changeAccount } from "./accountsApi";

const key = ["trusted-proxy"];
const path = "/api/admin/trusted-proxy";
type Settings = { network: string | null; connectingAddress: string | null };

async function readSettings(signal: AbortSignal): Promise<Settings> {
  return (await fetchApi(path, { signal })).json();
}

export default function TrustedProxySettings({
  requestToken,
}: {
  requestToken: string;
}) {
  const { t } = useTranslation();
  const id = useId();
  const client = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const settings = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => readSettings(signal),
    retry: false,
  });
  const save = useMutation({
    mutationFn: (network: string | null) =>
      changeAccount(path, requestToken, "PUT", { network }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: key });
      setDraft(null);
    },
  });
  const value = draft ?? settings.data?.network ?? "";
  const address = settings.data?.connectingAddress;
  const error =
    save.error instanceof ApiError && save.error.status === 409
      ? t("proxy.mismatch")
      : save.error instanceof ApiError && save.error.status === 400
        ? t("proxy.invalid")
        : save.error && apiErrorMessage(save.error, t);
  function edit(value: string) {
    setDraft(value);
    save.reset();
  }

  return (
    <Stack component="section" aria-labelledby={id} spacing={1.5}>
      <Typography component="h2" variant="h6" id={id}>
        {t("proxy.title")}
      </Typography>
      {settings.isPending && (
        <CircularProgress size={24} aria-label={t("common.loading")} />
      )}
      {settings.isError && (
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
      )}
      {settings.data && (
        <>
          <Stack
            component="form"
            spacing={1}
            onSubmit={(event) => {
              event.preventDefault();
              if (!save.isPending) {
                save.mutate(value.trim() || null);
              }
            }}
          >
            <TextField
              fullWidth
              size="small"
              label={t("proxy.network")}
              value={value}
              disabled={save.isPending}
              error={Boolean(error)}
              onChange={(event) => edit(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 64, dir: "ltr" } }}
            />
            <Stack
              direction="row"
              useFlexGap
              spacing={1}
              sx={{
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              {address && (
                <Stack
                  direction="row"
                  useFlexGap
                  spacing={0.75}
                  sx={{ alignItems: "center", flexWrap: "wrap", minWidth: 0 }}
                >
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ overflowWrap: "anywhere" }}
                  >
                    {t("proxy.observed")} <bdi dir="ltr">{address}</bdi>
                  </Typography>
                  <Button
                    size="small"
                    onClick={() => edit(address)}
                    disabled={save.isPending}
                  >
                    {t("proxy.useObserved")}
                  </Button>
                </Stack>
              )}
              <Button
                type="submit"
                loading={save.isPending}
                disabled={value.trim() === (settings.data.network ?? "")}
                sx={{ marginInlineStart: "auto" }}
              >
                {t("common.save")}
              </Button>
            </Stack>
          </Stack>
          {error && <Alert severity="error">{error}</Alert>}
          {save.isSuccess && (
            <Typography variant="body2" color="success.main" role="status">
              {t("common.saved")}
            </Typography>
          )}
        </>
      )}
    </Stack>
  );
}
