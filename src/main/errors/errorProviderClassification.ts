import type { NormalizedError } from "../../shared/types.js";
import { classifyProviderAuthError } from "./errorProviderAuthClassification.js";
import { classifyProviderCredentialsError } from "./errorProviderCredentialsClassification.js";
import { classifyProviderRequestStateError } from "./errorProviderRequestStateClassification.js";
import { classifyProviderServiceError } from "./errorProviderServiceClassification.js";
import type { ErrorClassificationContext } from "./errorClassificationTypes.js";

export function classifyProviderError(
  context: ErrorClassificationContext,
): NormalizedError | undefined {
  return (
    classifyProviderRequestStateError(context) ??
    classifyProviderAuthError(context) ??
    classifyProviderServiceError(context) ??
    classifyProviderCredentialsError(context)
  );
}
