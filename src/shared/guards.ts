import type { OperationStatus } from "./types.js";

export function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function isTerminalOperationStatus(status: OperationStatus): boolean {
	return status === "succeeded" || status === "failed" || status === "canceled" || status === "skipped";
}
