import ContentCopyOutlined from "@mui/icons-material/ContentCopyOutlined";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import {
  Alert,
  Button,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Stack,
  Switch,
  TextField,
  Tooltip,
} from "@mui/material";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { OpenIdSettings, OpenIdSettingsInput } from "./accountsApi";

type Props = {
  settings: OpenIdSettings | null;
  isSaving: boolean;
  saveError: string | null;
  onSave: (input: OpenIdSettingsInput) => void;
  saveSucceeded: boolean;
  onEdit: () => void;
};

export default function ProviderForm({
  settings,
  isSaving,
  saveError,
  onSave,
  saveSucceeded,
  onEdit,
}: Props) {
  const { t } = useTranslation();
  const clientSecretInput = useRef<HTMLInputElement>(null);
  const callbackInput = useRef<HTMLInputElement>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const callbackUrl = new URL(
    "/api/auth/openid/callback",
    window.location.origin,
  ).href;

  useEffect(() => {
    if (saveSucceeded && clientSecretInput.current) {
      clientSecretInput.current.value = "";
    }
  }, [saveSucceeded]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) {
      return;
    }
    const form = new FormData(event.currentTarget);
    onSave({
      issuer: String(form.get("issuer")).trim(),
      clientId: String(form.get("clientId")).trim(),
      clientSecret: String(form.get("clientSecret") ?? "") || null,
      callbackUrl: String(form.get("callbackUrl")).trim(),
      enabled: form.has("enabled"),
      allowRegistration: form.has("allowRegistration"),
      disablePasswordSignIn: !form.has("passwordSignIn"),
    });
  }

  async function copyCallback() {
    if (!callbackInput.current) {
      return;
    }
    try {
      await navigator.clipboard.writeText(callbackInput.current.value.trim());
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  return (
    <Stack
      component="form"
      spacing={2}
      onSubmit={submit}
      onChange={onEdit}
      aria-busy={isSaving}
    >
      {saveSucceeded && <Alert severity="success">{t("provider.saved")}</Alert>}
      {saveError && <Alert severity="error">{saveError}</Alert>}
      <TextField
        name="issuer"
        label={t("provider.issuer")}
        type="url"
        defaultValue={settings?.issuer}
        placeholder="https://id.example.com"
        required
        fullWidth
        disabled={isSaving}
      />
      <Stack
        direction="row"
        sx={{ flexDirection: { xs: "column", sm: "row" }, gap: 2 }}
      >
        <TextField
          name="clientId"
          label={t("provider.clientId")}
          defaultValue={settings?.clientId}
          required
          fullWidth
          disabled={isSaving}
        />
        <TextField
          name="clientSecret"
          inputRef={clientSecretInput}
          label={t("provider.clientSecret")}
          type="password"
          autoComplete="new-password"
          required={!settings?.hasClientSecret}
          slotProps={{
            input: {
              endAdornment: settings?.hasClientSecret && (
                <InputAdornment position="end">
                  <Tooltip title={t("provider.secretStored")}>
                    <IconButton
                      size="small"
                      edge="end"
                      aria-label={t("provider.secretStored")}
                    >
                      <InfoOutlined fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </InputAdornment>
              ),
            },
          }}
          fullWidth
          disabled={isSaving}
        />
      </Stack>
      <TextField
        name="callbackUrl"
        label={t("provider.callbackUrl")}
        type="url"
        inputRef={callbackInput}
        defaultValue={settings?.callbackUrl ?? callbackUrl}
        onChange={() => setCopyState("idle")}
        required
        fullWidth
        helperText={t(
          {
            idle: "provider.callbackHint",
            copied: "provider.callbackCopied",
            failed: "provider.callbackCopyFailed",
          }[copyState],
        )}
        slotProps={{
          formHelperText: { role: "status" },
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  aria-label={t("provider.copyCallback")}
                  title={t("provider.copyCallback")}
                  edge="end"
                  disabled={isSaving}
                  onClick={() => void copyCallback()}
                >
                  <ContentCopyOutlined fontSize="small" />
                </IconButton>
              </InputAdornment>
            ),
          },
        }}
        disabled={isSaving}
      />
      {[
        {
          name: "enabled",
          label: t("provider.enabled"),
          checked: settings?.enabled ?? true,
        },
        {
          name: "allowRegistration",
          label: t("provider.allowRegistration"),
          checked: settings?.allowRegistration ?? false,
        },
        {
          name: "passwordSignIn",
          label: t("provider.passwordSignIn"),
          checked: !settings?.disablePasswordSignIn,
        },
      ].map(({ name, label, checked }) => (
        <FormControlLabel
          key={name}
          control={<Switch name={name} defaultChecked={checked} />}
          label={label}
          labelPlacement="start"
          disabled={isSaving}
          sx={{ m: 0, px: 1.5, py: 0.5, justifyContent: "space-between" }}
        />
      ))}
      <Button
        type="submit"
        variant="contained"
        loading={isSaving}
        sx={{ alignSelf: { xs: "stretch", sm: "flex-end" } }}
      >
        {t("common.save")}
      </Button>
    </Stack>
  );
}
