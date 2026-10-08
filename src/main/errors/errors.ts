import type { NormalizedError } from "../../shared/types.js";
import { normalizeHttpStatus, normalizeOptionalTrimmedString } from "../normalization.js";
import { redact } from "../security/redaction.js";
import type { ErrorClassificationContext, NormalizedErrorCommon } from "./errorClassificationTypes.js";
import { normalizeRequestId, normalizeRetryCountFromAttempts, responseHeader } from "./errorProviderMetadata.js";
import { classifyProviderRequestStateError } from "./errorProviderRequestStateClassification.js";
import { classifyProviderServiceError } from "./errorProviderServiceClassification.js";
import { classifyTransportError } from "./errorTransportClassification.js";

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
		normalizeOptionalTrimmedString(err.BucketRegion) ??
		normalizeOptionalTrimmedString(err.Region) ??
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

function errorCauseText(cause: unknown): string {
	if (!cause) {
		return "";
	}
	if (cause instanceof Error) {
		const code = "code" in cause && typeof cause.code === "string" ? ` ${(cause as { code: string }).code}` : "";
		return `${cause.name} ${cause.message}${code} ${errorCauseText(cause.cause)}`;
	}
	if (typeof cause === "object") {
		const nestedCause = cause as { cause?: unknown; code?: unknown; message?: unknown };
		const code =
			"code" in nestedCause && (typeof nestedCause.code === "string" || typeof nestedCause.code === "number")
				? String(nestedCause.code)
				: "";
		const message =
			"message" in nestedCause && (typeof nestedCause.message === "string" || typeof nestedCause.message === "number")
				? String(nestedCause.message)
				: "";
		return `${code} ${message} ${errorCauseText(nestedCause.cause)}`;
	}
	if (typeof cause === "symbol" || typeof cause === "function") {
		return "";
	}
	return String(cause as string | number | bigint | boolean);
}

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

function classifyProviderError(context: ErrorClassificationContext): NormalizedError | undefined {
	return (
		classifyProviderRequestStateError(context) ??
		classifyProviderAuthError(context) ??
		classifyProviderServiceError(context) ??
		classifyProviderCredentialsError(context)
	);
}

function classifyProviderAuthError(context: ErrorClassificationContext): NormalizedError | undefined {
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
	if (lower.includes("expiredtoken") || lower.includes("invalidtoken") || lower.includes("session token")) {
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

function classifyProviderCredentialsError(context: ErrorClassificationContext): NormalizedError | undefined {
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
