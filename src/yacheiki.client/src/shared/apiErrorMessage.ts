import type { TFunction } from "i18next";
import { ApiError } from "./apiRequest";

function statusReason(status: number) {
  switch (status) {
    case 400:
    case 422:
      return "errors.invalidRequest";
    case 401:
      return "errors.signInRequired";
    case 403:
      return "errors.forbidden";
    case 404:
      return "errors.notFound";
    case 409:
    case 412:
      return "errors.conflict";
    case 413:
      return "errors.tooLarge";
    case 429:
      return "errors.rateLimited";
    case 502:
    case 503:
      return "errors.unavailable";
    case 504:
      return "errors.timeout";
    default:
      return status >= 500 ? "errors.server" : "errors.rejected";
  }
}

export function apiErrorMessage(error: Error, t: TFunction) {
  if (!(error instanceof ApiError)) {
    return t("errors.client");
  }
  if (error.status === null) {
    return t("errors.network");
  }
  return t("errors.http", {
    reason: t(statusReason(error.status)),
    status: error.status,
  });
}
