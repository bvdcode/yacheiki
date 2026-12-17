import { useEffect } from "react";
import { useTranslation } from "react-i18next";

export default function usePageTitle(...parts: (string | undefined)[]) {
  const { t } = useTranslation();
  const appName = t("appName");
  const title = [...parts, appName].filter(Boolean).join(" · ");

  useEffect(() => {
    document.title = title;
    return () => {
      document.title = appName;
    };
  }, [appName, title]);
}
