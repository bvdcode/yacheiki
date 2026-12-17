import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { documentsKey, path, write } from "./documentsApi";
import { importWorkbook } from "./openCalc";

export function useWorkbookImport(token: string) {
  const { t } = useTranslation();
  const query = useQueryClient();
  const navigate = useNavigate();
  const ref = useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const snapshot = await importWorkbook(file);
      const title =
        file.name
          .replace(/\.xlsx$/i, "")
          .trim()
          .slice(0, 200) || t("docs.untitled");
      const response = await write(path, token, { title, snapshot });
      const result: { id: string } = await response.json();
      return result;
    },
    onSuccess: ({ id }) => {
      void query.invalidateQueries({ queryKey: documentsKey });
      void navigate("/documents/" + id);
    },
  });

  const input = {
    ref,
    hidden: true,
    type: "file",
    accept: ".xlsx",
    disabled: upload.isPending,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.item(0);
      event.target.value = "";
      if (file) {
        upload.mutate(file);
      }
    },
  };
  return {
    input,
    open: () => ref.current?.click(),
    isPending: upload.isPending,
    error: upload.error,
    reset: upload.reset,
  };
}
