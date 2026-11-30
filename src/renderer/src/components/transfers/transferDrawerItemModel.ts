import { formatBytes } from "../../../../shared/modelFormatting.js";
import { escapeKeyForDisplay } from "../../../../shared/modelTextEscaping.js";
import type { OperationDetail, OperationReport, TransferItem, TransferStatus } from "../../../../shared/types.js";
import { formatTimestamp } from "../../formatters/objectDetailFormatters.js";

type StatusBadgeVariant = "default" | "destructive" | "outline" | "secondary";

export interface OperationReportItemModel {
	cancelAction?: { ariaLabel: string; title: string };
	details: OperationReportDetailModel[];
	metadata: string;
	retryAction?: { ariaLabel: string; title: string };
	statusLabel: string;
	statusVariant: StatusBadgeVariant;
	summary?: string;
	title: string;
}

export interface OperationReportDetailModel {
	hint?: string;
	key: string;
	statusLabel: string;
	message: string;
	statusVariant: StatusBadgeVariant;
	targetLabel: string;
}

export function buildOperationReportItemModel(report: OperationReport): OperationReportItemModel {
	const operationKind = titleCase(report.kind);
	const operationLabel = operationKind.toLowerCase();
	return {
		cancelAction: isCancelableStatus(report.status)
			? {
					ariaLabel: `Cancel ${operationLabel} operation`,
					title: "Cancel operation",
				}
			: undefined,
		details: orderedOperationDetails(report.details).map((detail) => operationReportDetailModel(report, detail)),
		metadata: formatOperationReportMetadata(report),
		retryAction:
			report.retryable === true
				? {
						ariaLabel: `Retry ${operationLabel} operation`,
						title: "Retry failed operation items",
					}
				: undefined,
		statusLabel: titleCase(report.status),
		statusVariant: statusBadgeVariant(report.status),
		summary: usefulOperationReportSummary(report),
		title: operationKind,
	};
}

function operationReportDetailModel(report: OperationReport, detail: OperationDetail): OperationReportDetailModel {
	return {
		hint: detail.error?.hint,
		key: `${report.id}:${detail.key}:${detail.targetKey ?? ""}`,
		statusLabel: titleCase(detail.status),
		message: detail.message,
		statusVariant: statusBadgeVariant(detail.status),
		targetLabel: detail.targetKey
			? `${escapeKeyForDisplay(detail.key)} -> ${escapeKeyForDisplay(detail.targetKey)}`
			: escapeKeyForDisplay(detail.key),
	};
}

function orderedOperationDetails(details: readonly OperationDetail[]): OperationDetail[] {
	return details
		.map((detail, index) => ({ detail, index }))
		.sort(
			(left, right) =>
				operationDetailGroup(left.detail) - operationDetailGroup(right.detail) || left.index - right.index,
		)
		.map(({ detail }) => detail);
}

function operationDetailGroup(detail: OperationDetail): number {
	if (detail.status === "failed") {
		return 0;
	}
	if (detail.status === "canceled" || detail.status === "skipped") {
		return 1;
	}
	return 2;
}

function formatOperationReportMetadata(report: OperationReport): string {
	const skipped = Math.max(0, report.itemCount - report.succeeded - report.failed - report.canceled);
	const counts = [
		formatCount(report.itemCount, "item"),
		...(
			[
				[report.succeeded, "succeeded"],
				[report.failed, "failed"],
				[report.canceled, "canceled"],
				[skipped, "skipped"],
			] as const
		).flatMap(([count, label]) => (count > 0 ? [`${count} ${label}`] : [])),
	];
	return `${counts.join(" · ")} · Updated ${formatTimestamp(report.updatedAt)} UTC`;
}

function formatCount(count: number, noun: string): string {
	return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function usefulOperationReportSummary(report: OperationReport): string | undefined {
	const summary = report.summary.trim();
	if (!summary) {
		return undefined;
	}
	const kind = report.kind.replaceAll("-", " ");
	const skipped = Math.max(0, report.itemCount - report.succeeded - report.failed - report.canceled);
	const genericTerminalSummaries = ["finished", "canceled"].map(
		(verb) =>
			`${kind} ${verb}: ${report.succeeded} succeeded, ${report.failed} failed, ${report.canceled} canceled, ${skipped} skipped.`,
	);
	const genericStateSummaries = [`${kind} queued.`, `${kind} running.`, `${kind} report.`, "Cancel requested."];
	const genericTerminalStateSummaries = ["completed", "finished", "canceled", "succeeded", "failed"].map(
		(state) => `${kind} ${state}.`,
	);
	const genericAttentionSummary = `${report.failed} ${kind}${report.failed === 1 ? "" : "s"} ${report.failed === 1 ? "needs" : "need"} attention.`;
	const normalizedSummary = summary.toLocaleLowerCase();
	return [
		...genericTerminalSummaries,
		...genericStateSummaries,
		...genericTerminalStateSummaries,
		genericAttentionSummary,
	].some((generic) => generic.toLocaleLowerCase() === normalizedSummary)
		? undefined
		: summary;
}

export type TransferLocalActionKind = "copy" | "open" | "reveal";

export interface TransferItemModel {
	cancelAction?: { ariaLabel: string; pendingLabel: string };
	keyLabel: string;
	localActions: TransferLocalActionModel[];
	moreActionsLabel?: string;
	retryAction?: { ariaLabel: string; pendingLabel: string };
	statusLabel: string;
	statusVariant: StatusBadgeVariant;
	summary: string;
}

export interface TransferLocalActionModel {
	ariaLabel: string;
	destination: string;
	kind: TransferLocalActionKind;
	label: string;
}

export function buildTransferItemModel(transfer: TransferItem, connectionDisplayName?: string): TransferItemModel {
	const keyLabel = escapeKeyForDisplay(transfer.key);
	const target = transferTargetLabel(transfer, keyLabel, connectionDisplayName);
	const localActions = transferLocalActions(transfer, target);
	const fileTransfer = transfer.kind === "download" || transfer.kind === "upload";
	return {
		cancelAction:
			fileTransfer && isCancelableStatus(transfer.status)
				? {
						ariaLabel: `Cancel ${transfer.kind} of ${target}`,
						pendingLabel: `Canceling ${transfer.kind} of ${target}`,
					}
				: undefined,
		keyLabel,
		localActions,
		moreActionsLabel: localActions.length > 1 ? `More actions for downloaded file ${target}` : undefined,
		retryAction:
			fileTransfer && (transfer.status === "failed" || transfer.status === "canceled")
				? {
						ariaLabel: `Retry ${transfer.kind} of ${target}`,
						pendingLabel: `Retrying ${transfer.kind} of ${target}`,
					}
				: undefined,
		statusLabel: titleCase(transfer.status),
		statusVariant: transfer.status === "succeeded" ? "outline" : statusBadgeVariant(transfer.status),
		summary: transferSummary(transfer),
	};
}

function transferSummary(transfer: TransferItem): string {
	const parts = [
		transfer.kind === "upload" ? "Upload" : "Download",
		transfer.bucket,
		formatTransferByteProgress(transfer),
	];
	if (transfer.attempts > 1) {
		parts.push(`Attempt ${transfer.attempts}`);
	}
	if (meaningfulTransferMessage(transfer.message)) {
		parts.push(escapeKeyForDisplay(transfer.message.trim()));
	}
	return parts.join(" · ");
}

function transferLocalActions(transfer: TransferItem, target: string): TransferLocalActionModel[] {
	if (transfer.kind !== "download" || !transfer.destination || transfer.status !== "succeeded") {
		return [];
	}
	return [
		{
			ariaLabel: `Open downloaded file for ${target}`,
			destination: transfer.destination,
			kind: "open",
			label: "Open",
		},
		{
			ariaLabel: `Reveal downloaded file for ${target} in folder`,
			destination: transfer.destination,
			kind: "reveal",
			label: "Reveal in folder",
		},
		{
			ariaLabel: `Copy local path for downloaded file ${target}`,
			destination: transfer.destination,
			kind: "copy",
			label: "Copy local path",
		},
	];
}

function transferTargetLabel(
	transfer: TransferItem,
	keyLabel: string,
	connectionDisplayName: string | undefined,
): string {
	const s3Uri = `s3://${transfer.bucket}/${keyLabel}`;
	if (!connectionDisplayName) {
		return s3Uri;
	}
	return transfer.kind === "upload" ? `${s3Uri} to ${connectionDisplayName}` : `${s3Uri} from ${connectionDisplayName}`;
}

const GENERIC_TRANSFER_MESSAGES = new Set([
	"cancel requested",
	"canceled",
	"cancelled",
	"complete",
	"completed",
	"download complete",
	"downloading",
	"queued",
	"retry queued",
	"upload complete",
	"uploading",
]);

function meaningfulTransferMessage(message: string): boolean {
	const normalized = message
		.trim()
		.replace(/[.!]+$/u, "")
		.toLowerCase();
	return normalized.length > 0 && !GENERIC_TRANSFER_MESSAGES.has(normalized);
}

export function formatTransferByteProgress(transfer: TransferItem): string {
	if (transfer.bytesTotal === undefined) {
		const verb = transfer.kind === "upload" ? "uploaded" : "downloaded";
		return `${formatBytes(Math.max(0, transfer.bytesDone))} ${verb}`;
	}
	const total = Math.max(0, transfer.bytesTotal);
	const completed = Math.min(total, Math.max(0, transfer.bytesDone));
	return `${formatBytes(completed)} of ${formatBytes(total)}`;
}

/** "metadata-rewrite" → "Metadata Rewrite"; statuses are single words. */
function titleCase(value: string): string {
	return value
		.split("-")
		.map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
		.join(" ");
}

function statusBadgeVariant(status: TransferStatus): StatusBadgeVariant {
	if (status === "failed") {
		return "destructive";
	}
	if (status === "succeeded") {
		return "default";
	}
	if (status === "running" || status === "canceling") {
		return "secondary";
	}
	return "outline";
}

function isCancelableStatus(status: TransferStatus): boolean {
	return status === "queued" || status === "running";
}
