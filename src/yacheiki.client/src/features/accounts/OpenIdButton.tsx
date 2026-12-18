import KeyOutlined from "@mui/icons-material/KeyOutlined";
import { Box, Button } from "@mui/material";
import { useEffect, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { useLocation } from "react-router-dom";

const buttonSizes = { login: "large", link: "medium" } as const;

type Props = {
  action: "login" | "link";
  requestToken: string;
  redirecting: boolean;
  setRedirecting: (value: boolean) => void;
  disabled: boolean;
  variant?: "outlined" | "contained";
  newTab?: boolean;
};

export default function OpenIdButton({
  action,
  requestToken,
  redirecting,
  setRedirecting,
  disabled,
  variant = "outlined",
  newTab = false,
}: Props) {
  const { pathname, search, hash } = useLocation();
  const { t } = useTranslation();

  useEffect(() => {
    function resetPending() {
      setRedirecting(false);
    }
    window.addEventListener("pageshow", resetPending);
    return () => window.removeEventListener("pageshow", resetPending);
  }, [setRedirecting]);

  function submit(event: FormEvent<HTMLFormElement>) {
    if (redirecting || disabled) {
      event.preventDefault();
      return;
    }
    if (!newTab) {
      setRedirecting(true);
    }
  }

  return (
    <Box
      component="form"
      action={`/api/auth/openid/${action}`}
      method="post"
      target={newTab ? "_blank" : undefined}
      rel={newTab ? "noopener" : undefined}
      onSubmit={submit}
      aria-busy={redirecting}
    >
      <input
        type="hidden"
        name="__RequestVerificationToken"
        value={requestToken}
      />
      {action === "login" && (
        <input
          type="hidden"
          name="timeZone"
          value={Intl.DateTimeFormat().resolvedOptions().timeZone}
        />
      )}
      {action === "login" && (
        <input
          type="hidden"
          name="returnUrl"
          value={newTab ? "/" : pathname + search + hash}
        />
      )}
      <Button
        type="submit"
        variant={variant}
        size={buttonSizes[action]}
        sx={
          action === "login" && variant === "contained"
            ? { minHeight: 44 }
            : undefined
        }
        fullWidth
        startIcon={<KeyOutlined />}
        loading={redirecting}
        loadingPosition="start"
        disabled={disabled}
      >
        {t({ login: "auth.openIdLogin", link: "auth.linkOpenId" }[action])}
      </Button>
    </Box>
  );
}
