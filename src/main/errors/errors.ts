import type { DiagnosticEntry, NormalizedError } from "../../shared/types.js";
import { normalizeHttpStatus, normalizeNonNegativeInteger, normalizeOptionalTrimmedString } from "../normalization.js";
import { redact } from "../security/redaction.js";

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

interface ErrorSignals {
	/** Lower-cased error names, codes, message and cause chain. */
	text: string;
	operation: string;
	httpStatus: number | undefined;
	correctRegion: string | undefined;
	common: Pick<NormalizedError, "redactedDetail" | "httpStatus" | "providerRequestId" | "retryCount">;
}

export function normalizeError(error: unknown, operation = "operation"): NormalizedError {
	if (isNormalizedError(error)) {
		return error;
	}
	const err = error as AwsLikeError;
	const code = [err.name, err.Code, err.code].filter(Boolean).join(" ");
	const message = err.message ?? String(error);
	const httpStatus = normalizeHttpStatus(err.$metadata?.httpStatusCode);
	const attempts = normalizeNonNegativeInteger(err.$metadata?.attempts);
	const signals: ErrorSignals = {
		text: `${code} ${message} ${errorCauseText(err.cause)}`.toLowerCase(),
		operation,
		httpStatus,
		correctRegion:
			normalizeOptionalTrimmedString(err.BucketRegion) ??
			normalizeOptionalTrimmedString(err.Region) ??
			bucketRegionHeader(err.$response),
		common: {
			redactedDetail: redact(error),
			httpStatus,
			providerRequestId:
				normalizeOptionalTrimmedString(err.$metadata?.requestId) ??
				normalizeOptionalTrimmedString(err.$metadata?.extendedRequestId),
			retryCount: attempts === undefined ? undefined : Math.max(0, attempts - 1),
		},
	};
	// The first match wins: a 403 carrying a clock-skew or signature code is not "access denied".
	return (
		classifyRequestState(signals) ??
		classifyAuth(signals) ??
		classifyService(signals) ??
		classifyMissingCredentials(signals) ??
		classifyTransport(signals) ?? {
			category: "unknown",
			title: "Provider error",
			message: redact(message),
			hint: "Open diagnostics for the redacted provider detail.",
			...signals.common,
		}
	);
}

/** What a diagnostic entry records about the provider's answer when it reports `error`. */
export function errorDiagnosticFields(
	error: NormalizedError,
): Pick<DiagnosticEntry, "httpStatus" | "providerRequestId" | "retryCount" | "raw"> {
	return {
		httpStatus: error.httpStatus,
		providerRequestId: error.providerRequestId,
		retryCount: error.retryCount,
		raw: error.redactedDetail,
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
		const code = "code" in cause && typeof cause.code === "string" ? ` ${cause.code}` : "";
		return `${cause.name} ${cause.message}${code} ${errorCauseText(cause.cause)}`;
	}
	if (typeof cause === "object") {
		const nested = cause as { cause?: unknown; code?: unknown; message?: unknown };
		const code = typeof nested.code === "string" || typeof nested.code === "number" ? String(nested.code) : "";
		const message =
			typeof nested.message === "string" || typeof nested.message === "number" ? String(nested.message) : "";
		return `${code} ${message} ${errorCauseText(nested.cause)}`;
	}
	if (typeof cause === "symbol" || typeof cause === "function") {
		return "";
	}
	return String(cause as string | number | bigint | boolean);
}

function bucketRegionHeader(response: unknown): string | undefined {
	if (typeof response !== "object" || response === null || !("headers" in response) || !response.headers) {
		return undefined;
	}
	for (const [name, value] of Object.entries(response.headers) as [string, unknown][]) {
		if (name.toLowerCase() !== "x-amz-bucket-region") {
			continue;
		}
		// Node's http layer delivers a repeated header as an array.
		return (Array.isArray(value) ? value : [value]).map(normalizeOptionalTrimmedString).find(Boolean);
	}
	return undefined;
}

function classifyRequestState({ text, correctRegion, common }: ErrorSignals): NormalizedError | undefined {
	if (
		text.includes("requesttimetooskewed") ||
		text.includes("requesttimetoo skewed") ||
		text.includes("requesttimeskewed")
	) {
		return {
			category: "clock-skew",
			title: "Local clock skew",
			message: "The request timestamp differs too much from the provider.",
			hint: "Synchronize the system clock and retry.",
			...common,
		};
	}
	if (text.includes("invalidobjectstate")) {
		return {
			category: "invalid-object-state",
			title: "Object must be restored first",
			message: "The provider reports that this archived object is not currently readable or rewritable.",
			hint: "Restore Glacier or Deep Archive objects before copy or metadata rewrite operations.",
			...common,
		};
	}
	if (
		text.includes("permanentredirect") ||
		text.includes("authorizationheadermalformed") ||
		text.includes("wrong region") ||
		(Boolean(correctRegion) && text.includes("region"))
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

function classifyAuth({ text, common }: ErrorSignals): NormalizedError | undefined {
	if (text.includes("invalidaccesskeyid") || text.includes("invalid access key")) {
		return {
			category: "signature",
			title: "Invalid access key",
			message: "The provider rejected the access key ID.",
			hint: "Check the access key ID for this connection, then retry.",
			...common,
		};
	}
	if (text.includes("signature")) {
		return {
			category: "signature",
			title: "Signature mismatch",
			message: "The provider could not verify the request signature.",
			hint: "Check the secret key, region, endpoint, and path-style/virtual-hosted addressing.",
			...common,
		};
	}
	if (text.includes("expiredtoken") || text.includes("invalidtoken") || text.includes("session token")) {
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

function classifyService({ text, operation, httpStatus, common }: ErrorSignals): NormalizedError | undefined {
	if (
		text.includes("slowdown") ||
		text.includes("throttl") ||
		text.includes("toomanyrequests") ||
		text.includes("too many requests") ||
		text.includes("rate exceeded") ||
		text.includes("rate limit") ||
		text.includes("limitexceeded") ||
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
	if (text.includes("accessdenied") || text.includes("access denied") || httpStatus === 403) {
		return {
			category: "access-denied",
			title: "Permission denied",
			message: `The provider denied ${operation}.`,
			hint: accessDeniedHint(operation.toLowerCase()),
			...common,
		};
	}
	if (text.includes("nosuchbucket") || text.includes("nosuchkey") || httpStatus === 404) {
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

function accessDeniedHint(operation: string): string {
	if (operation.includes("list buckets")) {
		return "Check that the credentials allow bucket discovery, such as s3:ListAllMyBuckets, or pin buckets manually.";
	}
	if (operation.includes("list bucket") || operation.includes("list prefix") || operation.includes("list-prefix")) {
		return "Check that the credentials allow s3:ListBucket for this bucket and prefix.";
	}
	if (operation.includes("head bucket") || operation.includes("test connection")) {
		return "Check endpoint reachability and bucket permissions such as s3:ListBucket or s3:HeadBucket where supported.";
	}
	if (
		operation.includes("download") ||
		operation.includes("preview") ||
		operation.includes("head object") ||
		operation.includes("head destination")
	) {
		return "Check that the credentials allow s3:GetObject for the object key.";
	}
	if (operation.includes("delete")) {
		return "Check that the credentials allow s3:DeleteObject for the selected key or prefix.";
	}
	if (operation.includes("upload")) {
		return "Check that the credentials allow s3:PutObject for the destination key.";
	}
	if (operation.includes("tag")) {
		return "Check that the credentials allow s3:GetObjectTagging and s3:PutObjectTagging for this object.";
	}
	if (operation.includes("metadata") || operation.includes("rewrite")) {
		return "Check that the credentials allow CopyObject-style rewrite permissions, including s3:GetObject on the source and s3:PutObject on the destination.";
	}
	if (operation.includes("rename") || operation.includes("move") || operation.includes("copy")) {
		return "Check that the credentials allow CopyObject-style move permissions, including s3:GetObject on the source, s3:PutObject on the destination, and s3:DeleteObject for source cleanup.";
	}
	return "Check the bucket policy and the specific S3 action required for this operation.";
}

function classifyMissingCredentials({ text, common }: ErrorSignals): NormalizedError | undefined {
	if (
		text.includes("no stored credentials") ||
		text.includes("missing credentials") ||
		text.includes("could not load credentials") ||
		(text.includes("credential") && text.includes("not found"))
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

const NETWORK_FAILURE_MARKERS = [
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

function classifyTransport({ text, httpStatus, common }: ErrorSignals): NormalizedError | undefined {
	if (text.includes("ca bundle")) {
		return {
			category: "tls",
			title: "Custom CA bundle unavailable",
			message: "The configured custom CA bundle could not be read.",
			hint: "Check the custom CA bundle path and file permissions, then retry.",
			...common,
		};
	}
	if (
		text.includes("certificate") ||
		text.includes("self-signed") ||
		text.includes("self signed") ||
		/\btls\b|\btlsv\d|\berr_(?:ssl_)?tls/u.test(text)
	) {
		return {
			category: "tls",
			title: "TLS certificate problem",
			message: "The endpoint certificate could not be verified.",
			hint: "Configure a custom CA bundle. Use skip TLS verification only as a last resort.",
			...common,
		};
	}
	if (NETWORK_FAILURE_MARKERS.some((marker) => text.includes(marker)) || /\bdns\b/u.test(text)) {
		return {
			category: "network",
			title: "Endpoint unreachable",
			message: "Bucky could not reach the endpoint.",
			hint: "Check the endpoint URL, proxy environment variables, network, and scheme.",
			...common,
		};
	}
	if (text.includes("preconditionfailed") || httpStatus === 412) {
		return {
			category: "precondition-failed",
			title: "Object changed during operation",
			message: "The provider rejected a precondition while the operation was running.",
			hint: "Retry. Move operations keep the original untouched unless its copy succeeded.",
			...common,
		};
	}
	return undefined;
}
