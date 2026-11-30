import { REPORT_DETAIL_PREVIEW_LIMIT, TERMINAL_REPORT_LIMIT } from "../../shared/constants.js";
import { isRecord, isTerminalOperationStatus } from "../../shared/guards.js";
import { nowIso } from "../../shared/modelDefaults.js";
import type {
	OperationDetail,
	OperationId,
	OperationKind,
	OperationReport,
	OperationStatus,
} from "../../shared/types.js";
import { normalizeRestoredError } from "../errors/normalizedErrorRestore.js";
import { normalizeOptionalTimestamp, normalizeOptionalTrimmedString } from "../normalization.js";
import { redact, redactText } from "../security/redaction.js";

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

export function normalizeOperationReport(
	input: unknown,
	options: { preserveRetryable?: boolean } = {},
): OperationReport | undefined {
	if (!isRecord(input)) {
		return undefined;
	}
	const report = input as Partial<OperationReport>;
	const id = normalizeOptionalTrimmedString(report.id) as OperationId | undefined;
	if (!id || !isOperationKind(report.kind) || !isOperationStatus(report.status)) {
		return undefined;
	}
	const details = normalizeOperationDetails(
		report.detailsArchived === true && Array.isArray(report.details)
			? report.details.slice(0, REPORT_DETAIL_PREVIEW_LIMIT)
			: report.details,
	);
	const aggregateCounts = {
		itemCount: normalizeCount(report.itemCount),
		succeeded: normalizeCount(report.succeeded),
		failed: normalizeCount(report.failed),
		canceled: normalizeCount(report.canceled),
	};
	const detailCounts =
		details.length > 0 && report.detailsArchived !== true
			? detailBackedCounts(details, aggregateCounts)
			: aggregateCounts;
	const status =
		details.length > 0 && report.detailsArchived !== true
			? statusForDetails(report.status, details, detailCounts, aggregateCounts)
			: report.status;
	const normalized: OperationReport = {
		id,
		kind: report.kind,
		status,
		createdAt: normalizeOptionalTimestamp(report.createdAt) ?? nowIso(),
		updatedAt: normalizeOptionalTimestamp(report.updatedAt) ?? nowIso(),
		summary: redactText(report.summary),
		...detailCounts,
		details,
	};
	if (report.detailsArchived === true) normalized.detailsArchived = true;
	if (
		options.preserveRetryable &&
		report.retryable === true &&
		normalized.status === "failed" &&
		normalized.failed > 0
	) {
		normalized.retryable = true;
	}
	return normalized;
}

export function normalizeOperationDetails(input: unknown): OperationDetail[] {
	if (!Array.isArray(input)) {
		return [];
	}
	return input.map(normalizeOperationDetail).filter((detail): detail is OperationDetail => Boolean(detail));
}

function normalizeOperationDetail(input: unknown): OperationDetail | undefined {
	if (!isRecord(input)) {
		return undefined;
	}
	const detail = input as Partial<OperationDetail>;
	if (!isOperationDetailStatus(detail.status) || !isNonEmptyString(detail.key)) {
		return undefined;
	}
	return {
		key: redact(detail.key),
		targetKey: isNonEmptyString(detail.targetKey) ? redact(detail.targetKey) : undefined,
		status: detail.status,
		message: redactText(detail.message),
		error: normalizeRestoredError(detail.error),
	};
}

function isOperationDetailStatus(value: unknown): value is OperationDetail["status"] {
	return isOperationStatus(value) && isTerminalOperationStatus(value);
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === "string" && value.length > 0;
}

interface OperationReportCounts {
	itemCount: number;
	succeeded: number;
	failed: number;
	canceled: number;
}

function statusForDetails(
	restoredStatus: OperationStatus,
	details: OperationDetail[],
	counts: Pick<OperationReportCounts, "succeeded" | "failed" | "canceled">,
	aggregateCounts: Pick<OperationReportCounts, "itemCount">,
): OperationStatus {
	if (!isTerminalOperationStatus(restoredStatus)) {
		return restoredStatus;
	}
	const skipped = details.filter((detail) => detail.status === "skipped").length;
	if (counts.failed > 0) {
		return "failed";
	}
	if (counts.canceled > 0 || (restoredStatus === "canceled" && aggregateCounts.itemCount === details.length)) {
		return "canceled";
	}
	if (counts.succeeded === 0 && skipped > 0) {
		return "skipped";
	}
	return "succeeded";
}

function detailBackedCounts(
	details: OperationDetail[],
	aggregateCounts: Pick<OperationReportCounts, "itemCount" | "failed" | "canceled">,
): OperationReportCounts {
	const detailFailed = details.filter((detail) => detail.status === "failed").length;
	const detailCanceled = details.filter((detail) => detail.status === "canceled").length;
	const preserveOperationLevelCounts = aggregateCounts.itemCount === details.length;
	return {
		itemCount: details.length,
		succeeded: details.filter((detail) => detail.status === "succeeded").length,
		failed: preserveOperationLevelCounts ? Math.max(detailFailed, aggregateCounts.failed) : detailFailed,
		canceled: preserveOperationLevelCounts ? Math.max(detailCanceled, aggregateCounts.canceled) : detailCanceled,
	};
}

// Typed as records so that a member added to either union cannot be forgotten here.
const OPERATION_KINDS: Record<OperationKind, true> = {
	download: true,
	upload: true,
	delete: true,
	copy: true,
	rename: true,
	"tag-edit": true,
	"metadata-rewrite": true,
};
const OPERATION_STATUSES: Record<OperationStatus, true> = {
	queued: true,
	running: true,
	canceling: true,
	succeeded: true,
	failed: true,
	canceled: true,
	skipped: true,
};

function isOperationKind(value: unknown): value is OperationKind {
	return typeof value === "string" && Object.hasOwn(OPERATION_KINDS, value);
}

function isOperationStatus(value: unknown): value is OperationStatus {
	return typeof value === "string" && Object.hasOwn(OPERATION_STATUSES, value);
}

function normalizeCount(value: unknown): number {
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
