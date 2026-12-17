import { Alert, Button, Divider, Stack, TextField } from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import usePageTitle from "../../shared/usePageTitle";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import { ApiError } from "../../shared/apiRequest";
import OpenIdButton from "./OpenIdButton";
import { changeAccount, type SessionStatus, sessionKey } from "./accountsApi";

export default function SignInForm({ session }: { session: SessionStatus }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { requestToken, openIdEnabled, disablePasswordSignIn, setupRequired } =
    session;
  usePageTitle(t(setupRequired ? "auth.setupTitle" : "auth.loginTitle"));
  const showPasswordForm = setupRequired || !disablePasswordSignIn;
  const [redirecting, setRedirecting] = useState(false);

  const signIn = useMutation({
    mutationFn: (form: FormData) => {
      const input = {
        username: String(form.get("username")).trim(),
        password: String(form.get("password")),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };
      const path = setupRequired ? "/api/auth/setup" : "/api/auth/login";
      return changeAccount(path, requestToken, "POST", input);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: sessionKey }),
  });
  const busy = signIn.isPending || redirecting;

  function errorMessage(error: Error) {
    if (error instanceof ApiError) {
      if (error.status === 429) {
        return t("auth.rateLimited");
      }
      if (setupRequired && error.status === 400) {
        return t("auth.setupError");
      }
      if (!setupRequired && error.status === 401) {
        return t("auth.loginError");
      }
    }
    return apiErrorMessage(error, t);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy) {
      signIn.mutate(new FormData(event.currentTarget));
    }
  }

  return (
    <Stack spacing={3}>
      {signIn.isError && (
        <Alert severity="error">{errorMessage(signIn.error)}</Alert>
      )}
      {showPasswordForm && (
        <Stack
          component="form"
          aria-busy={signIn.isPending}
          onSubmit={submit}
          spacing={2}
        >
          <TextField
            name="username"
            label={t("auth.username")}
            autoComplete="username"
            disabled={busy}
            slotProps={{
              htmlInput: { maxLength: 64, minLength: setupRequired ? 3 : 1 },
            }}
            required
            fullWidth
          />
          <TextField
            name="password"
            label={t("auth.password")}
            type="password"
            autoComplete={setupRequired ? "new-password" : "current-password"}
            disabled={busy}
            slotProps={{
              htmlInput: { maxLength: 128, minLength: setupRequired ? 12 : 1 },
            }}
            helperText={setupRequired ? t("auth.passwordHint") : undefined}
            required
            fullWidth
          />
          <Button
            type="submit"
            variant="contained"
            size="large"
            loading={signIn.isPending}
            disabled={redirecting}
          >
            {t(setupRequired ? "auth.setupAction" : "auth.loginAction")}
          </Button>
        </Stack>
      )}
      {!setupRequired && openIdEnabled && (
        <Stack spacing={2}>
          {showPasswordForm && <Divider />}
          <OpenIdButton
            action="login"
            requestToken={requestToken}
            redirecting={redirecting}
            setRedirecting={setRedirecting}
            disabled={signIn.isPending}
            variant={showPasswordForm ? "outlined" : "contained"}
          />
        </Stack>
      )}
    </Stack>
  );
}
