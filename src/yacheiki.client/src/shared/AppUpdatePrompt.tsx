import CloseRounded from "@mui/icons-material/CloseRounded";
import { Button, IconButton, Stack } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useSnackbar } from "notistack";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useTranslation } from "react-i18next";
import {
  hasUpdate,
  readReleaseVersion,
  releaseVersion,
} from "./releaseVersion";

function UpdateActions({
  onUpdate,
  onClose,
}: {
  onUpdate: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [updating, startUpdate] = useTransition();

  return (
    <Stack direction="row" sx={{ alignItems: "center", ml: "auto" }}>
      <Button loading={updating} onClick={() => startUpdate(onUpdate)}>
        {t("pwa.update")}
      </Button>
      <IconButton size="small" aria-label={t("common.close")} onClick={onClose}>
        <CloseRounded fontSize="small" />
      </IconButton>
    </Stack>
  );
}

export default function AppUpdatePrompt({
  confirm,
}: {
  confirm?: () => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const { enqueueSnackbar, closeSnackbar } = useSnackbar();
  const guard = useRef(confirm);
  useLayoutEffect(() => {
    guard.current = confirm;
    return () => {
      guard.current = undefined;
    };
  }, [confirm]);
  const [dismissed, setDismissed] = useState<string>();
  const { data: available } = useQuery({
    queryKey: ["releaseVersion"],
    queryFn: readReleaseVersion,
    enabled: !!releaseVersion,
    initialData: releaseVersion,
    refetchOnMount: false,
    retry: false,
  });

  useEffect(() => {
    if (
      !releaseVersion ||
      !available ||
      dismissed === available ||
      !hasUpdate(releaseVersion, available)
    ) {
      return;
    }
    const close = () => setDismissed(available);
    async function update() {
      const check = guard.current;
      if (check && (!(await check()) || guard.current !== check)) {
        return;
      }
      window.location.reload();
    }
    const id = enqueueSnackbar(t("pwa.updateAvailable"), {
      persist: true,
      action: <UpdateActions onUpdate={update} onClose={close} />,
    });
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) {
        close();
      }
    }
    window.addEventListener("keydown", dismissOnEscape);
    return () => {
      window.removeEventListener("keydown", dismissOnEscape);
      closeSnackbar(id);
    };
  }, [available, closeSnackbar, dismissed, enqueueSnackbar, t]);

  return null;
}
