import type { ConnectionId, CreateObjectKind } from "../shared/types.js";

export function normalizeStringValue(value: unknown, label: string): string {
	if (typeof value !== "string") {
		throw new Error(`${label} must be a string.`);
	}
	return value;
}

export function normalizeRequiredString(value: unknown, label: string): string {
	const trimmed = normalizeStringValue(value, label).trim();
	if (!trimmed) {
		throw new Error(`${label} must not be empty.`);
	}
	return trimmed;
}

export function normalizeNonEmptyString(value: unknown, label: string): string {
	const string = normalizeStringValue(value, label);
	if (!string) {
		throw new Error(`${label} must not be empty.`);
	}
	return string;
}

export function normalizeOptionalTrimmedString(value: unknown): string | undefined {
	if (typeof value !== "string") {
		return undefined;
	}
	const trimmed = value.trim();
	return trimmed || undefined;
}

export function normalizeOptionalTimestamp(value: unknown): string | undefined {
	const trimmed = normalizeOptionalTrimmedString(value);
	if (!trimmed) {
		return undefined;
	}
	const parsed = Date.parse(trimmed);
	return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
}

export function normalizeRequiredBoolean(value: unknown, label: string): boolean {
	if (typeof value !== "boolean") {
		throw new Error(`${label} must be a boolean.`);
	}
	return value;
}

export function normalizeHttpStatus(value: unknown): number | undefined {
	if (typeof value !== "number" || !Number.isInteger(value) || value < 100 || value > 599) {
		return undefined;
	}
	return value;
}

export function normalizeNonNegativeInteger(value: unknown): number | undefined {
	if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
		return undefined;
	}
	return value;
}

export function normalizeCreateObjectKind(value: unknown): CreateObjectKind {
	if (value !== "folder" && value !== "text-file") {
		throw new Error("Create object kind must be folder or text-file.");
	}
	return value;
}

// The S3 identity fields carry the same rule and label wherever they enter: IPC, the queue and the adapter.
export function normalizeConnectionId(value: unknown): ConnectionId {
	return normalizeRequiredString(value, "Connection id") as ConnectionId;
}

export function normalizeBucketName(value: unknown): string {
	return normalizeRequiredString(value, "Bucket");
}

export function normalizeObjectKey(value: unknown): string {
	return normalizeNonEmptyString(value, "Object key");
}
