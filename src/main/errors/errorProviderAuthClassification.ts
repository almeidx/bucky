import type { NormalizedError } from "../../shared/types.js";
import type { ErrorClassificationContext } from "./errorClassificationTypes.js";

export function classifyProviderAuthError(
  context: ErrorClassificationContext,
): NormalizedError | undefined {
  const { common, lower } = context;
  if (lower.includes("invalidaccesskeyid") || lower.includes("invalid access key")) {
    return {
      category: "signature",
      title: "Invalid access key",
      message: "The provider rejected the access key ID.",
      hint: "Check the access key ID for this connection, then retry.",
      ...common,
    };
  }
  if (lower.includes("signaturedoesnotmatch") || lower.includes("signature")) {
    return {
      category: "signature",
      title: "Signature mismatch",
      message: "The provider could not verify the request signature.",
      hint: "Check the secret key, region, endpoint, and path-style/virtual-hosted addressing.",
      ...common,
    };
  }
  if (
    lower.includes("expiredtoken") ||
    lower.includes("invalidtoken") ||
    lower.includes("session token")
  ) {
    return {
      category: "session-expired",
      title: "Session credentials expired",
      message: "The temporary credentials are no longer valid.",
      hint: "Refresh or re-import the credentials, then retry.",
      ...common,
    };
  }
  return undefined;
}
