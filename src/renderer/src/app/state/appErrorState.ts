import type { NormalizedError } from "../../../../shared/types.js";

export function normalizedProviderError(error: unknown): NormalizedError | undefined {
  if (!error || typeof error !== "object") {
    return undefined;
  }
  const candidate = error as Partial<NormalizedError>;
  return typeof candidate.category === "string" && typeof candidate.message === "string"
    ? (candidate as NormalizedError)
    : undefined;
}

export function bucketDiscoveryErrorMessage(error: unknown): string {
  return (
    normalizedProviderError(error)?.message ??
    (error instanceof Error ? error.message : "Bucket discovery failed.")
  );
}

export function objectDetailsErrorMarksBucketError(error: NormalizedError): boolean {
  return [
    "clock-skew",
    "credentials-unavailable",
    "network",
    "region-mismatch",
    "session-expired",
    "signature",
    "throttling",
    "tls",
  ].includes(error.category);
}

export function userActionErrorMessage(error: unknown): string {
  const normalizedError = normalizedProviderError(error);
  if (normalizedError?.message.trim()) {
    return normalizedError.message.trim();
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  if (typeof error === "string" && error.trim()) {
    return error.trim();
  }
  return "Action failed.";
}
