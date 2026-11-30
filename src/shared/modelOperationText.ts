import type { OperationKind, OperationReport } from "./types.js";

/**
 * Texts the queue writes that only restate a status the activity list already shows as a badge
 * and counts. The queue builds them here so the list can recognise them without parsing prose.
 */
export const TRANSFER_STATUS_MESSAGES = {
	cancelRequested: "Cancel requested.",
	canceled: "Canceled.",
	downloadComplete: "Download complete.",
	downloading: "Downloading.",
	queued: "Queued.",
	retryQueued: "Retry queued.",
	uploadComplete: "Upload complete.",
	uploading: "Uploading.",
} as const;

const STATUS_ONLY_TRANSFER_MESSAGES: ReadonlySet<string> = new Set(Object.values(TRANSFER_STATUS_MESSAGES));

export function isStatusOnlyTransferMessage(message: string): boolean {
	return STATUS_ONLY_TRANSFER_MESSAGES.has(message);
}

export const OPERATION_CANCEL_REQUESTED_SUMMARY = "Cancel requested.";

/** "tag-edit" → "Tag edit queued." */
export function operationQueuedSummary(kind: OperationKind): string {
	const label = kind.replaceAll("-", " ");
	return `${label.slice(0, 1).toUpperCase()}${label.slice(1)} queued.`;
}

type OperationReportCounts = Pick<OperationReport, "canceled" | "failed" | "kind" | "succeeded">;

export function operationFinishedSummary(
	report: OperationReportCounts,
	verb: "canceled" | "finished",
	skipped: number,
): string {
	return `${report.kind} ${verb}: ${report.succeeded} succeeded, ${report.failed} failed, ${report.canceled} canceled, ${skipped} skipped.`;
}

export function isStatusOnlyOperationSummary(report: OperationReport): boolean {
	const skipped = Math.max(0, report.itemCount - report.succeeded - report.failed - report.canceled);
	return (
		report.summary === OPERATION_CANCEL_REQUESTED_SUMMARY ||
		report.summary === operationQueuedSummary(report.kind) ||
		report.summary === operationFinishedSummary(report, "finished", skipped) ||
		report.summary === operationFinishedSummary(report, "canceled", skipped)
	);
}
