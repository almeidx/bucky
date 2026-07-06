import type { NormalizedError } from "../../shared/types.js";
import { accessDeniedHint } from "./errorAccessDeniedHints.js";
import type { ErrorClassificationContext } from "./errorClassificationTypes.js";

export function classifyProviderServiceError(
  context: ErrorClassificationContext,
): NormalizedError | undefined {
  const { common, httpStatus, lower, operation } = context;
  if (
    lower.includes("slowdown") ||
    lower.includes("throttl") ||
    lower.includes("toomanyrequests") ||
    lower.includes("too many requests") ||
    lower.includes("rate exceeded") ||
    lower.includes("rate limit") ||
    lower.includes("limitexceeded") ||
    httpStatus === 429 ||
    httpStatus === 503
  ) {
    return {
      category: "throttling",
      title: "Provider throttled the request",
      message: "The provider is slowing requests down.",
      hint: "Bucky will back off through the SDK retry policy; retry later if the operation fails.",
      ...common,
    };
  }
  if (lower.includes("accessdenied") || lower.includes("access denied") || httpStatus === 403) {
    return {
      category: "access-denied",
      title: "Permission denied",
      message: `The provider denied ${operation}.`,
      hint: accessDeniedHint(operation),
      ...common,
    };
  }
  if (lower.includes("nosuchbucket") || lower.includes("nosuchkey") || httpStatus === 404) {
    return {
      category: "not-found",
      title: "Not found",
      message: "The bucket or key was not found.",
      hint: "Check the bucket name, raw key, and object-vs-prefix ambiguity.",
      ...common,
    };
  }
  return undefined;
}
