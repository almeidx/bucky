import { isRecord } from "../../shared/guards.js";
import type { ErrorCategory, NormalizedError } from "../../shared/types.js";
import { normalizeHttpStatus, normalizeNonNegativeInteger } from "../normalization.js";
import { redactOptionalText } from "../security/redaction.js";

/**
 * Rebuilds a `NormalizedError` from persisted JSON, redacting every string it
 * keeps. Returns undefined when the category or any of the three required
 * strings is missing.
 */
export function normalizeRestoredError(input: unknown): NormalizedError | undefined {
	if (!isRecord(input)) {
		return undefined;
	}
	const error = input as Partial<NormalizedError>;
	const title = redactOptionalText(error.title);
	const message = redactOptionalText(error.message);
	const hint = redactOptionalText(error.hint);
	if (!isErrorCategory(error.category) || !title || !message || !hint) {
		return undefined;
	}
	return {
		category: error.category,
		title,
		message,
		hint,
		redactedDetail: redactOptionalText(error.redactedDetail),
		httpStatus: normalizeHttpStatus(error.httpStatus),
		providerRequestId: redactOptionalText(error.providerRequestId),
		retryCount: normalizeNonNegativeInteger(error.retryCount),
		correctRegion: redactOptionalText(error.correctRegion),
	};
}

// Typed as a record so that a category added to the union cannot be forgotten here.
const ERROR_CATEGORIES: Record<ErrorCategory, true> = {
	"access-denied": true,
	"not-found": true,
	signature: true,
	"credentials-unavailable": true,
	"session-expired": true,
	"region-mismatch": true,
	throttling: true,
	"clock-skew": true,
	network: true,
	tls: true,
	"invalid-object-state": true,
	"precondition-failed": true,
	"partial-batch": true,
	unknown: true,
};

function isErrorCategory(value: unknown): value is ErrorCategory {
	return typeof value === "string" && Object.hasOwn(ERROR_CATEGORIES, value);
}
