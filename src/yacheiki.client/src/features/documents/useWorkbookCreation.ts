import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useContext, useRef, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { randomAnimalName } from "../../shared/i18n/randomAnimalName";
import { AccountToolbarContext } from "../accounts/accountToolbarContext";
import {
  documentsKey,
  path,
  titleMaxLength,
  write,
  type Workbook,
} from "./documentsApi";
import { importWorkbook } from "./openCalc";

const mutationKey = [...documentsKey, "create"];

export function useWorkbookCreation(token: string, catalog?: Workbook[]) {
  const { t } = useTranslation();
  const query = useQueryClient();
  const navigate = useNavigate();
  const toolbar = useContext(AccountToolbarContext);
  const ref = useRef<HTMLInputElement>(null);
  const creation = useMutation({
    mutationKey,
    // CatalogChanged can arrive before the create response and editor mount.
    onMutate: () => catalog,
    mutationFn: async (file?: File) => {
      const snapshot = file && (await importWorkbook(file));
      const title = file
        ? file.name
            .replace(/\.xlsx$/i, "")
            .slice(0, titleMaxLength)
            .trim() || t("docs.untitled")
        : randomAnimalName(t);
      const response = await write(path, token, { title, snapshot });
      const result: { id: string } = await response.json();
      return result;
    },
    onSuccess: ({ id }, file) => {
      toolbar?.setCreatedId(id);
      toolbar?.setCreatedBlank?.(!file);
      void query.invalidateQueries({ queryKey: documentsKey });
      return navigate("/documents/" + id);
    },
  });

  const input = {
    ref,
    hidden: true,
    type: "file",
    accept: ".xlsx",
    disabled: creation.isPending,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.item(0);
      event.target.value = "";
      if (file) {
        creation.mutate(file);
      }
    },
  };
  const opening = creation.isPending || creation.isSuccess;
  return {
    input,
    open: () => ref.current?.click(),
    create: () => {
      if (!query.isMutating({ mutationKey })) {
        creation.mutate(undefined);
      }
    },
    catalog: opening ? creation.context : catalog,
    opening,
    creating: opening && !creation.variables,
    importing: opening && !!creation.variables,
    errorKey: creation.isError
      ? creation.variables
        ? "docs.importError"
        : "docs.createError"
      : null,
    reset: creation.reset,
  };
}
