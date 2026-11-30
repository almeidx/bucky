import type { CreateObjectKind } from "../shared/types.js";

/** Asserts `value` is a string and returns it verbatim. */
export function normalizeStringValue(value: unknown, label: string): string {
	if (typeof value !== "string") {
		throw new Error(`${label} must be a string.`);
	}
	return value;
}

/** Asserts `value` is a string with non-whitespace content and returns it trimmed. */
export function normalizeRequiredString(value: unknown, label: string): string {
	const trimmed = normalizeStringValue(value, label).trim();
	if (!trimmed) {
		throw new Error(`${label} must not be empty.`);
	}
	return trimmed;
}

/** Asserts `value` is a non-empty string, keeping any surrounding whitespace. */
export function normalizeNonEmptyString(value: unknown, label: string): string {
	const string = normalizeStringValue(value, label);
	if (!string) {
		throw new Error(`${label} must not be empty.`);
	}
	return string;
}

/** Trims `value`, mapping non-strings and blank strings to `undefined`. */
export function normalizeOptionalTrimmedString(value: unknown): string | undefined {
	if (typeof value !== "string") {
		return undefined;
	}
	const trimmed = value.trim();
	return trimmed || undefined;
}

/** Parses a date string to ISO 8601, mapping non-strings, blanks and unparsable dates to `undefined`. */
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
