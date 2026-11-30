import { TERMINAL_REPORT_LIMIT } from "../../shared/constants.js";
import type { OperationReport } from "../../shared/types.js";
import { isTerminalOperationStatus, normalizeOperationReport } from "./reportPersistenceNormalization.js";

export function mergeRecentReports(
	liveReports: readonly unknown[],
	persistedReports: readonly unknown[],
	limit = TERMINAL_REPORT_LIMIT,
): OperationReport[] {
	const reportsById = new Map<string, OperationReport>();
	for (const report of [...liveReports, ...persistedReports]) {
		const normalized = normalizeOperationReport(report);
		if (normalized && isTerminalOperationStatus(normalized.status) && !reportsById.has(normalized.id)) {
			reportsById.set(normalized.id, normalized);
		}
	}
	return [...reportsById.values()].slice(0, limit);
}

export function reportDrawerItems(
	liveReports: readonly unknown[],
	persistedReports: readonly unknown[],
	limit = TERMINAL_REPORT_LIMIT,
): OperationReport[] {
	const reportsById = new Map<string, OperationReport>();
	for (const report of liveReports) {
		const normalized = normalizeOperationReport(report, { preserveRetryable: true });
		if (normalized) {
			reportsById.set(normalized.id, normalized);
		}
	}
	for (const report of persistedReports) {
		const normalized = normalizeOperationReport(report);
		if (normalized && isTerminalOperationStatus(normalized.status) && !reportsById.has(normalized.id)) {
			reportsById.set(normalized.id, normalized);
		}
	}
	let terminalCount = 0;
	return [...reportsById.values()].filter(
		(report) => !isTerminalOperationStatus(report.status) || ++terminalCount <= limit,
	);
}

export function operationReportsEqual(left: OperationReport[], right: OperationReport[]): boolean {
	return JSON.stringify(left) === JSON.stringify(right);
}
