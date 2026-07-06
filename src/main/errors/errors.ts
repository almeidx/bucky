import type { NormalizedError } from "../../shared/types.js";
import type { NormalizedErrorCommon } from "./errorClassificationTypes.js";
import { errorCauseText } from "./errorCauseText.js";
import { isNormalizedError, type AwsLikeError } from "./errorNormalizedShape.js";
import {
  normalizeHttpStatus,
  normalizeOptionalString,
  normalizeRequestId,
  normalizeRetryCountFromAttempts,
  responseHeader,
} from "./errorProviderMetadata.js";
import { classifyProviderError } from "./errorProviderClassification.js";
import { classifyTransportError } from "./errorTransportClassification.js";
import { redact } from "../security/redaction.js";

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
  const common: NormalizedErrorCommon = {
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

  const context = { lower, operation, message, httpStatus, correctRegion, common };
  return (
    classifyProviderError(context) ??
    classifyTransportError(context) ?? {
      category: "unknown",
      title: "Provider error",
      message: redact(message),
      hint: "Open diagnostics for the redacted provider detail.",
      ...common,
    }
  );
}
