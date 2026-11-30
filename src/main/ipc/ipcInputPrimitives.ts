import type { ConnectionId } from "../../shared/types.js";
import { normalizeRequiredString } from "../normalization.js";

/** The one "non-empty string or throw" check for IPC inputs that carry their own message. */
export function assertNonEmptyString(value: unknown, message: string): asserts value is string {
	if (typeof value !== "string" || !value.trim()) {
		throw new Error(message);
	}
}

export function normalizeRequiredId(value: unknown, message: string): string {
	assertNonEmptyString(value, message);
	return value.trim();
}

export function normalizeConnectionId(value: unknown): ConnectionId {
	return normalizeRequiredString(value, "Connection id") as ConnectionId;
}

/** `undefined` and blank strings mean "unset"; anything else is kept verbatim. */
export function normalizeOptionalUntrimmedString(value: unknown, label: string): string | undefined {
	if (value === undefined) {
		return undefined;
	}
	if (typeof value !== "string") {
		throw new Error(`${label} must be a string.`);
	}
	return value.trim() ? value : undefined;
}
