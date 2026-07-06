import type { NormalizedError } from "../../shared/types.js";

export interface AwsLikeError {
  name?: string;
  Code?: string;
  code?: string;
  message?: string;
  cause?: unknown;
  $metadata?: {
    httpStatusCode?: unknown;
    requestId?: unknown;
    extendedRequestId?: unknown;
    attempts?: unknown;
  };
  $response?: unknown;
  BucketRegion?: string;
  Region?: string;
}

export function isNormalizedError(error: unknown): error is NormalizedError {
  return (
    typeof error === "object" &&
    error !== null &&
    "category" in error &&
    "title" in error &&
    "message" in error &&
    "hint" in error
  );
}
