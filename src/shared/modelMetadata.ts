import { MAX_OBJECT_TAGS } from "./constants.js";
import { isRecord } from "./guards.js";
import type { MetadataRewriteInput } from "./types.js";

const METADATA_REWRITE_IMPLEMENTATION_NOTICE =
	"Changing system or user metadata has no in-place API; Bucky rewrites the object server-side with CopyObject and MetadataDirective=REPLACE. This may change the ETag and creates a new version on versioned buckets.";

export const EMPTY_USER_METADATA_KEY_WARNING = "User metadata keys cannot be empty.";
export const DUPLICATE_USER_METADATA_KEYS_WARNING = "User metadata keys are case-insensitive and must be unique.";
export const DUPLICATE_TAG_KEYS_WARNING = "Tag keys are case-insensitive and must be unique.";

const NO_METADATA_CHANGES_WARNING = "No metadata changes were provided.";

export function validateMetadataRewrite(input: MetadataRewriteInput): string[] {
	const warnings = [METADATA_REWRITE_IMPLEMENTATION_NOTICE];
	const userMetadata = input.userMetadata;
	const metadataIsRecord = isRecord(userMetadata);
	const metadataEntries = metadataIsRecord ? Object.entries(userMetadata) : [];
	if (!metadataIsRecord) {
		warnings.push("User metadata must be an object.");
	}
	if (metadataEntries.some(([, value]) => typeof value !== "string")) {
		warnings.push("User metadata values must be strings.");
	}
	if (
		!input.contentType &&
		!input.contentDisposition &&
		!input.contentEncoding &&
		!input.cacheControl &&
		metadataEntries.length === 0
	) {
		warnings.push(NO_METADATA_CHANGES_WARNING);
	}
	if (metadataEntries.some(([key]) => normalizeUserMetadataKey(key) === "")) {
		warnings.push(EMPTY_USER_METADATA_KEY_WARNING);
	}
	if (metadataIsRecord && hasCaseInsensitiveDuplicateKeys(input.userMetadata, normalizeUserMetadataKey)) {
		warnings.push(DUPLICATE_USER_METADATA_KEYS_WARNING);
	}
	const restoreWarning = metadataRewriteRestoreWarning(input.storageClass);
	if (restoreWarning) {
		warnings.push(restoreWarning);
	}
	return warnings;
}

// The notice and the no-op hint are advisory; every other warning from
// validateMetadataRewrite means the rewrite must not be sent.
export function isBlockingMetadataRewriteWarning(warning: string): boolean {
	return warning !== METADATA_REWRITE_IMPLEMENTATION_NOTICE && warning !== NO_METADATA_CHANGES_WARNING;
}

export function normalizeUserMetadataKey(key: string): string {
	return key.trim().replace(/^x-amz-meta-/iu, "");
}

export function normalizeUserMetadataRecord(record: Record<string, string>): Record<string, string> {
	return Object.fromEntries(Object.entries(record).map(([key, value]) => [normalizeUserMetadataKey(key), value]));
}

export function metadataRewriteRestoreWarning(storageClass?: string): string | undefined {
	if (!storageClass) {
		return undefined;
	}
	const normalized = storageClass.replace(/[\s-]+/gu, "_").toUpperCase();
	if (normalized !== "GLACIER" && normalized !== "DEEP_ARCHIVE" && normalized !== "GLACIER_FLEXIBLE_RETRIEVAL") {
		return undefined;
	}
	return `Metadata rewrite is unavailable for ${storageClass} objects until they are restored first.`;
}

export function validateObjectTags(tags: unknown): string[] {
	const warnings: string[] = [];
	if (!isRecord(tags)) {
		return ["Tags must be an object."];
	}
	const entries = Object.entries(tags);
	if (entries.some(([, value]) => typeof value !== "string")) {
		warnings.push("Tag values must be strings.");
	}
	if (entries.length > MAX_OBJECT_TAGS) {
		warnings.push(
			`S3 objects can have at most ${MAX_OBJECT_TAGS} tags. Remove ${entries.length - MAX_OBJECT_TAGS} tag(s) before saving.`,
		);
	}
	if (entries.some(([key]) => key.trim() === "")) {
		warnings.push("Tag keys cannot be empty.");
	}
	if (hasCaseInsensitiveDuplicateKeys(tags)) {
		warnings.push(DUPLICATE_TAG_KEYS_WARNING);
	}
	return warnings;
}

function hasCaseInsensitiveDuplicateKeys(
	record: Record<string, unknown>,
	normalizeKey: (key: string) => string = (key) => key.trim(),
): boolean {
	const seen = new Set<string>();
	for (const key of Object.keys(record)) {
		const normalized = normalizeKey(key).toLowerCase();
		if (!normalized) {
			continue;
		}
		if (seen.has(normalized)) {
			return true;
		}
		seen.add(normalized);
	}
	return false;
}
