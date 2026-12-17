import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { documentsKey, path, read, write, type Workbook } from "./documentsApi";
import { subscribe } from "./live";

export function useWorkbookCatalog(userId: string, token: string) {
  const query = useQueryClient();
  const [deleteId, setDeleteId] = useState<string>();
  const docs = useQuery({
    queryKey: [...documentsKey, userId],
    queryFn: ({ signal }) => read<Workbook[]>(path, signal),
  });
  useEffect(
    () =>
      subscribe(
        () => void query.invalidateQueries({ queryKey: documentsKey }),
        (id, revision, modified) => {
          query.setQueryData<Workbook[]>([...documentsKey, userId], (items) => {
            const current = items?.find((item) => item.id === id);
            if (!items || !current || current.revision >= revision) {
              return items;
            }
            return items
              .map((item) =>
                item.id === id ? { ...item, modified, revision } : item,
              )
              .sort((a, b) => Date.parse(b.modified) - Date.parse(a.modified));
          });
        },
      ),
    [query, userId],
  );

  const deletion = useMutation({
    meta: { errorTitle: "docs.deleteError" },
    mutationFn: (id: string) =>
      write(path + "/" + id, token, undefined, "DELETE"),
    onSuccess: (_, id) => {
      setDeleteId(undefined);
      query.setQueryData<Workbook[]>([...documentsKey, userId], (items) =>
        items?.filter((item) => item.id !== id),
      );
    },
  });

  return {
    docs,
    deletion,
    setDeleteId,
    deleteTarget: docs.data?.find(
      (item) => item.id === deleteId && item.isOwner,
    ),
  };
}
