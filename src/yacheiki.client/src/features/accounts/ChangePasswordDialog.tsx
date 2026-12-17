import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import { useSnackbar } from "notistack";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import { ApiError } from "../../shared/apiRequest";
import { changeAccount } from "./accountsApi";

export default function ChangePasswordDialog({
  requestToken,
  onClose,
}: {
  requestToken: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { enqueueSnackbar } = useSnackbar();
  const id = useId();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const mismatch = confirmation.length > 0 && confirmation !== newPassword;
  const save = useMutation({
    mutationFn: () =>
      changeAccount("/api/auth/password", requestToken, "PUT", {
        currentPassword,
        newPassword,
      }),
    onSuccess: () => {
      enqueueSnackbar(t("security.passwordChanged"), { variant: "success" });
      onClose();
    },
  });

  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      onClose={save.isPending ? undefined : onClose}
      aria-labelledby={id}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (
            currentPassword &&
            newPassword.length >= 12 &&
            newPassword === confirmation &&
            !save.isPending
          ) {
            save.mutate();
          }
        }}
      >
        <DialogTitle id={id}>{t("security.changePassword")}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {save.isError && (
              <Alert severity="error">
                {save.error instanceof ApiError && save.error.status === 422
                  ? t("security.incorrectPassword")
                  : apiErrorMessage(save.error, t)}
              </Alert>
            )}
            <TextField
              required
              autoFocus
              type="password"
              autoComplete="current-password"
              label={t("security.currentPassword")}
              value={currentPassword}
              disabled={save.isPending}
              slotProps={{ htmlInput: { maxLength: 128 } }}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
            <TextField
              required
              type="password"
              autoComplete="new-password"
              label={t("security.newPassword")}
              value={newPassword}
              disabled={save.isPending}
              helperText={t("auth.passwordHint")}
              slotProps={{ htmlInput: { minLength: 12, maxLength: 128 } }}
              onChange={(event) => setNewPassword(event.target.value)}
            />
            <TextField
              required
              type="password"
              autoComplete="new-password"
              label={t("security.confirmPassword")}
              value={confirmation}
              disabled={save.isPending}
              error={mismatch}
              helperText={mismatch ? t("security.passwordMismatch") : undefined}
              slotProps={{ htmlInput: { maxLength: 128 } }}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={save.isPending}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            loading={save.isPending}
            disabled={
              !currentPassword ||
              newPassword.length < 12 ||
              newPassword !== confirmation
            }
          >
            {t("common.save")}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
