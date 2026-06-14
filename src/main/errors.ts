import type { NormalizedError } from "../shared/types.js";
import { redact } from "./redaction.js";

interface AwsLikeError {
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

export function normalizeError(error: unknown, operation = "operation"): NormalizedError {
  if (isNormalizedError(error)) {
    return error;
  }
  const err = error as AwsLikeError;
  const code = [err.name, err.Code, err.code].filter(Boolean).join(" ");
  const message = err.message ?? String(error);
  const detail = redact(error);
  const httpStatus = normalizeHttpStatus(err.$metadata?.httpStatusCode);
  const requestId = normalizeRequestId(err.$metadata?.requestId, err.$metadata?.extendedRequestId);
  const retryCount = normalizeRetryCountFromAttempts(err.$metadata?.attempts);
  const common = {
    redactedDetail: detail,
    httpStatus,
    providerRequestId: requestId,
    retryCount,
  };
  const lower = `${code} ${message} ${errorCauseText(err.cause)}`.toLowerCase();
  const correctRegion =
    normalizeOptionalString(err.BucketRegion) ??
    normalizeOptionalString(err.Region) ??
    responseHeader(err.$response, "x-amz-bucket-region");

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
  if (lower.includes("custom ca bundle") || lower.includes("ca bundle")) {
    return {
      category: "tls",
      title: "Custom CA bundle unavailable",
      message: "The configured custom CA bundle could not be read.",
      hint: "Check the custom CA bundle path and file permissions, then retry.",
      ...common,
    };
  }
  if (lower.includes("certificate") || lower.includes("tls") || lower.includes("self-signed")) {
    return {
      category: "tls",
      title: "TLS certificate problem",
      message: "The endpoint certificate could not be verified.",
      hint: "Configure a custom CA bundle. Use skip TLS verification only as a last resort.",
      ...common,
    };
  }
  if (isNetworkFailure(lower)) {
    return {
      category: "network",
      title: "Endpoint unreachable",
      message: "Bucky could not reach the endpoint.",
      hint: "Check the endpoint URL, proxy environment variables, network, and scheme.",
      ...common,
    };
  }
  if (lower.includes("preconditionfailed") || httpStatus === 412) {
    return {
      category: "precondition-failed",
      title: "Object changed during operation",
      message: "The provider rejected a precondition while the operation was running.",
      hint: "Retry. Move operations keep the original untouched unless its copy succeeded.",
      ...common,
    };
  }
  return {
    category: "unknown",
    title: "Provider error",
    message: redact(message),
    hint: "Open diagnostics for the redacted provider detail.",
    ...common,
  };
}

function isNormalizedError(error: unknown): error is NormalizedError {
  return (
    typeof error === "object" &&
    error !== null &&
    "category" in error &&
    "title" in error &&
    "message" in error &&
    "hint" in error
  );
}

function errorCauseText(cause: unknown): string {
  if (!cause) {
    return "";
  }
  if (cause instanceof Error) {
    const code =
      "code" in cause && typeof cause.code === "string"
        ? ` ${(cause as { code: string }).code}`
        : "";
    return `${cause.name} ${cause.message}${code} ${errorCauseText(cause.cause)}`;
  }
  if (typeof cause === "object") {
    const nestedCause = cause as { cause?: unknown; code?: unknown; message?: unknown };
    const code = "code" in nestedCause ? String(nestedCause.code ?? "") : "";
    const message = "message" in nestedCause ? String(nestedCause.message ?? "") : "";
    return `${code} ${message} ${errorCauseText(nestedCause.cause)}`;
  }
  return String(cause);
}

function isNetworkFailure(lower: string): boolean {
  const transportMarkers = [
    "econnaborted",
    "econnrefused",
    "econnreset",
    "ehostunreach",
    "enetunreach",
    "epipe",
    "etimedout",
    "eai_again",
    "enotfound",
    "connection refused",
    "connection reset",
    "connect timeout",
    "connect timed out",
    "network unreachable",
    "no route to host",
    "broken pipe",
    "socket hang up",
  ];

  return transportMarkers.some((needle) => lower.includes(needle)) || /\bdns\b/u.test(lower);
}

function accessDeniedHint(operation: string): string {
  const lower = operation.toLowerCase();
  if (lower.includes("list buckets")) {
    return "Check that the credentials allow bucket discovery, such as s3:ListAllMyBuckets, or pin buckets manually.";
  }
  if (
    lower.includes("list bucket") ||
    lower.includes("list prefix") ||
    lower.includes("list-prefix")
  ) {
    return "Check that the credentials allow s3:ListBucket for this bucket and prefix.";
  }
  if (lower.includes("head bucket") || lower.includes("test connection")) {
    return "Check endpoint reachability and bucket permissions such as s3:ListBucket or s3:HeadBucket where supported.";
  }
  if (
    lower.includes("download") ||
    lower.includes("preview") ||
    lower.includes("head object") ||
    lower.includes("head destination")
  ) {
    return "Check that the credentials allow s3:GetObject for the object key.";
  }
  if (lower.includes("delete")) {
    return "Check that the credentials allow s3:DeleteObject for the selected key or prefix.";
  }
  if (lower.includes("upload")) {
    return "Check that the credentials allow s3:PutObject for the destination key.";
  }
  if (lower.includes("tag")) {
    return "Check that the credentials allow s3:GetObjectTagging and s3:PutObjectTagging for this object.";
  }
  if (lower.includes("metadata") || lower.includes("rewrite")) {
    return "Check that the credentials allow CopyObject-style rewrite permissions, including s3:GetObject on the source and s3:PutObject on the destination.";
  }
  if (lower.includes("rename") || lower.includes("move") || lower.includes("copy")) {
    return "Check that the credentials allow CopyObject-style move permissions, including s3:GetObject on the source, s3:PutObject on the destination, and s3:DeleteObject for source cleanup.";
  }
  return "Check the bucket policy and the specific S3 action required for this operation.";
}

function responseHeader(response: unknown, name: string): string | undefined {
  const headers =
    typeof response === "object" && response && "headers" in response
      ? (response as { headers?: Record<string, unknown> }).headers
      : undefined;
  if (!headers) {
    return undefined;
  }
  const normalizedName = name.toLowerCase();
  for (const [headerName, value] of Object.entries(headers)) {
    if (headerName.toLowerCase() === normalizedName) {
      return normalizeHeaderValue(value);
    }
  }
  return undefined;
}

function normalizeHeaderValue(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const normalized = normalizeOptionalString(item);
      if (normalized) {
        return normalized;
      }
    }
    return undefined;
  }
  return normalizeOptionalString(value);
}

function normalizeHttpStatus(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 100 || value > 599) {
    return undefined;
  }
  return value;
}

function normalizeRetryCountFromAttempts(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    return undefined;
  }
  return Math.max(0, value - 1);
}

function normalizeRequestId(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value !== "string") {
      continue;
    }
    const trimmed = value.trim();
    if (trimmed) {
      return trimmed;
    }
  }
  return undefined;
}

function normalizeOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
