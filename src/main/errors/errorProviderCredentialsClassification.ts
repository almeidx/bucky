import type { NormalizedError } from "../../shared/types.js";
import type { ErrorClassificationContext } from "./errorClassificationTypes.js";

export function classifyProviderCredentialsError(
  context: ErrorClassificationContext,
): NormalizedError | undefined {
  const { common, lower } = context;
  if (
    lower.includes("no stored credentials") ||
    lower.includes("missing credentials") ||
    lower.includes("could not load credentials") ||
    (lower.includes("credential") && lower.includes("not found"))
  ) {
    return {
      category: "credentials-unavailable",
      title: "Credentials unavailable",
      message: "No stored credentials are available for this connection.",
      hint: "Re-enter this connection's credentials or import them again, then retry.",
      ...common,
    };
  }
  return undefined;
}
