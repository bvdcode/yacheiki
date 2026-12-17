import { MutationCache, QueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { apiErrorMessage } from "./apiErrorMessage";
import i18n from "./i18n";

export function createAppQueryClient() {
  return new QueryClient({
    mutationCache: new MutationCache({
      onError(error, _variables, _context, mutation) {
        const errorTitle = mutation.meta?.errorTitle;
        if (typeof errorTitle === "string") {
          enqueueSnackbar(
            `${i18n.t(errorTitle)} ${apiErrorMessage(error, i18n.t)}`,
            {
              variant: "error",
            },
          );
        }
      },
    }),
  });
}
