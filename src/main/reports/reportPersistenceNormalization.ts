import { REPORT_DETAIL_PREVIEW_LIMIT } from "../../shared/constants.js";
import type {
	OperationDetail,
	OperationId,
	OperationKind,
	OperationReport,
	OperationStatus,
} from "../../shared/types.js";
import { normalizeRestoredError } from "../errors/normalizedErrorRestore.js";
import { redact, redactText } from "../security/redaction.js";

export function normalizeOperationReport(
	input: unknown,
	options: { preserveRetryable?: boolean } = {},
): OperationReport | undefined {
	if (!input || typeof input !== "object" || Array.isArray(input)) {
		return undefined;
	}
	const report = input as Partial<OperationReport>;
	const id = normalizeOperationId(report.id);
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
		createdAt: normalizeTimestamp(report.createdAt),
		updatedAt: normalizeTimestamp(report.updatedAt),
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
	if (!input || typeof input !== "object" || Array.isArray(input)) {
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
	return value === "succeeded" || value === "failed" || value === "skipped" || value === "canceled";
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

export function isTerminalOperationStatus(status: OperationStatus): boolean {
	return status === "succeeded" || status === "failed" || status === "canceled" || status === "skipped";
}

function isOperationKind(value: unknown): value is OperationKind {
	return (
		value === "download" ||
		value === "upload" ||
		value === "delete" ||
		value === "copy" ||
		value === "rename" ||
		value === "tag-edit" ||
		value === "metadata-rewrite"
	);
}

function isOperationStatus(value: unknown): value is OperationStatus {
	return (
		value === "queued" ||
		value === "running" ||
		value === "canceling" ||
		value === "succeeded" ||
		value === "failed" ||
		value === "canceled" ||
		value === "skipped"
	);
}

function normalizeOperationId(value: unknown): OperationId | undefined {
	return typeof value === "string" && value.trim() ? (value.trim() as OperationId) : undefined;
}

function normalizeTimestamp(value: unknown): string {
	if (typeof value !== "string") {
		return new Date().toISOString();
	}
	const trimmed = value.trim();
	if (!trimmed) {
		return new Date().toISOString();
	}
	const parsed = Date.parse(trimmed);
	return Number.isFinite(parsed) ? new Date(parsed).toISOString() : new Date().toISOString();
}

function normalizeCount(value: unknown): number {
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
