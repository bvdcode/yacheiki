import {
  Alert,
  Button,
  Divider,
  Paper,
  Skeleton,
  Stack,
  Typography,
  TextField,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import { ApiError } from "../../shared/apiRequest";
import { settingsPageSurface } from "../../shared/pageLayout";
import usePageTitle from "../../shared/usePageTitle";
import ProviderForm from "./ProviderForm";
import TrustedProxySettings from "./TrustedProxySettings";
import {
  changeAccount,
  readOpenIdSettings,
  sessionKey,
  type OpenIdSettingsInput,
} from "./accountsApi";

const providerKey = ["openid-settings"];

export default function AdminPage({ requestToken }: { requestToken: string }) {
  const { t } = useTranslation();
  usePageTitle(t("auth.admin"));
  const queryClient = useQueryClient();
  const createUser = useMutation({
    mutationFn: (form: HTMLFormElement) => {
      const data = new FormData(form);
      return changeAccount("/api/admin/users", requestToken, "POST", {
        username: String(data.get("username")).trim(),
        password: String(data.get("password")),
      });
    },
    onSuccess: (_, form) => form.reset(),
  });
  const settings = useQuery({
    queryKey: providerKey,
    queryFn: ({ signal }) => readOpenIdSettings(signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const save = useMutation({
    mutationFn: (input: OpenIdSettingsInput) =>
      changeAccount("/api/admin/openid", requestToken, "PUT", input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: sessionKey }),
        queryClient.invalidateQueries({ queryKey: providerKey }),
      ]);
    },
  });

  function readSaveError(error: Error) {
    if (error instanceof ApiError) {
      if (error.status === 400) {
        return t("provider.saveError");
      }
      if (error.status === 409) {
        return t("provider.passwordSignInConflict");
      }
    }
    return apiErrorMessage(error, t);
  }
  const saveError = save.error && readSaveError(save.error);

  return (
    <Paper
      component="section"
      aria-labelledby="provider-title"
      variant="outlined"
      sx={settingsPageSurface}
    >
      <Stack spacing={2.5}>
        <Typography component="h1" variant="h6" id="provider-title">
          {t("auth.openId")}
        </Typography>
        {settings.isSuccess && (
          <ProviderForm
            settings={settings.data}
            isSaving={save.isPending}
            saveError={saveError}
            saveSucceeded={save.isSuccess}
            onSave={save.mutate}
            onEdit={save.reset}
          />
        )}
        {!settings.isSuccess && (settings.isPending || settings.isFetching) && (
          <Stack role="status" aria-label={t("common.loading")} spacing={2}>
            <Skeleton variant="rounded" height={56} />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <Skeleton
                variant="rounded"
                height={56}
                sx={{ flex: { sm: 1 } }}
              />
              <Skeleton
                variant="rounded"
                height={56}
                sx={{ flex: { sm: 1 } }}
              />
            </Stack>
            <Skeleton variant="rounded" height={80} />
            <Skeleton variant="rounded" height={48} />
          </Stack>
        )}
        {settings.isError && !settings.isFetching && (
          <Stack spacing={1.5}>
            <Alert severity="error">
              {t("provider.loadError")} {apiErrorMessage(settings.error, t)}
            </Alert>
            <Button
              variant="outlined"
              onClick={() => void settings.refetch()}
              sx={{ alignSelf: { xs: "stretch", sm: "flex-end" } }}
            >
              {t("common.retry")}
            </Button>
          </Stack>
        )}
        <Divider />
        <TrustedProxySettings requestToken={requestToken} />
        <Divider />
        <Typography component="h2" variant="h6">
          {t("docs.localUser")}
        </Typography>
        <Stack
          component="form"
          direction={{ xs: "column", sm: "row" }}
          sx={{ alignItems: { sm: "flex-start" }, gap: 2 }}
          onSubmit={(event) => {
            event.preventDefault();
            createUser.mutate(event.currentTarget);
          }}
        >
          <TextField
            required
            size="small"
            name="username"
            label={t("auth.username")}
            autoComplete="off"
            slotProps={{
              htmlInput: { pattern: "[a-zA-Z0-9._\\-]{3,64}", maxLength: 64 },
            }}
            fullWidth
          />
          <TextField
            required
            size="small"
            type="password"
            name="password"
            label={t("auth.password")}
            autoComplete="new-password"
            helperText={t("auth.passwordHint")}
            slotProps={{ htmlInput: { minLength: 12, maxLength: 128 } }}
            fullWidth
          />
          <Button
            type="submit"
            loading={createUser.isPending}
            variant="contained"
          >
            {t("common.create")}
          </Button>
        </Stack>
        {createUser.error && (
          <Alert severity="error">{apiErrorMessage(createUser.error, t)}</Alert>
        )}
        {createUser.isSuccess && (
          <Alert severity="success">{t("docs.added")}</Alert>
        )}
      </Stack>
    </Paper>
  );
}
