import type { NormalizedError } from "../../shared/types.js";
import type { ErrorClassificationContext } from "./errorClassificationTypes.js";

export function classifyProviderRequestStateError(
  context: ErrorClassificationContext,
): NormalizedError | undefined {
  const { common, correctRegion, lower } = context;
  if (
    lower.includes("requesttimetooskewed") ||
    lower.includes("requesttimetoo skewed") ||
    lower.includes("requesttimeskewed")
  ) {
    return {
      category: "clock-skew",
      title: "Local clock skew",
      message: "The request timestamp differs too much from the provider.",
      hint: "Synchronize the system clock and retry.",
      ...common,
    };
  }
  if (lower.includes("invalidobjectstate")) {
    return {
      category: "invalid-object-state",
      title: "Object must be restored first",
      message:
        "The provider reports that this archived object is not currently readable or rewritable.",
      hint: "Restore Glacier or Deep Archive objects before copy or metadata rewrite operations.",
      ...common,
    };
  }
  if (
    lower.includes("permanentredirect") ||
    lower.includes("authorizationheadermalformed") ||
    lower.includes("wrong region") ||
    (Boolean(correctRegion) && lower.includes("region"))
  ) {
    return {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      ...common,
      correctRegion,
    };
  }
  return undefined;
}
