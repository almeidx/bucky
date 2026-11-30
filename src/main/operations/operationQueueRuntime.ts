import { REPORT_DETAIL_PREVIEW_LIMIT, TERMINAL_REPORT_LIMIT, TERMINAL_TRANSFER_LIMIT } from "../../shared/constants.js";
import { isTerminalOperationStatus } from "../../shared/guards.js";
import { createId, nowIso } from "../../shared/modelDefaults.js";
import { formatBytes } from "../../shared/modelFormatting.js";
import {
	OPERATION_CANCEL_REQUESTED_SUMMARY,
	operationFinishedSummary,
	TRANSFER_STATUS_MESSAGES,
} from "../../shared/modelOperationText.js";
import type {
	ConnectionId,
	OperationDetail,
	OperationId,
	OperationReport,
	TransferId,
	TransferItem,
} from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { type Logger, warnBestEffort } from "../logging/logger.js";
import type { OperationReportArchive } from "../reports/operationReportArchive.js";
import { ConnectionOperationLimiter } from "../s3/connectionOperationLimiter.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { cleanupTransferPartFile, type DownloadPartialRegistry } from "./operationQueueDownloadPartFiles.js";
import { DownloadTargetReservations } from "./operationQueueDownloadTargets.js";
import {
	type DownloadTransferContext,
	OperationQueueHistory,
	type OperationRetryContext,
	type UploadRetryContext,
} from "./operationQueueHistory.js";

export type OperationQueueChange = "progress" | "change" | "terminal";

interface ByteProgress {
	done: number;
	total?: number;
}

export function formatByteProgress(progress: ByteProgress): string {
	return progress.total === undefined
		? formatBytes(progress.done)
		: formatBytes(progress.done) + " / " + formatBytes(progress.total);
}

interface TransferProgress {
	done: number;
	total: number;
	unknown: number;
	active: Map<TransferItem, ByteProgress>;
}

export interface OperationQueueOptions {
	adapter: S3Adapter;
	logger: Logger;
	partialRegistry: DownloadPartialRegistry;
	reportArchive: OperationReportArchive;
	historyDirectory: string;
}

export function completeSkippedTransfer(transfer: TransferItem, message: string): void {
	transfer.status = "skipped";
	transfer.message = message;
	transfer.completedAt = nowIso();
}

export function completeCanceledTransfer(
	transfer: TransferItem,
	message: string = TRANSFER_STATUS_MESSAGES.canceled,
): void {
	transfer.status = "canceled";
	transfer.message = message;
	transfer.completedAt = nowIso();
}

export function markTransferCanceled(transfer: TransferItem, message: string): void {
	if (!isTerminalOperationStatus(transfer.status)) {
		completeCanceledTransfer(transfer, message);
	}
}

/**
 * The live state of one queue: reports, transfers, their abort controllers and retry contexts,
 * and the bounded history kept once work is terminal. Operation runners report into it.
 */
export class OperationQueueRuntime {
	readonly transfers: TransferItem[] = [];
	readonly reports: OperationReport[] = [];
	readonly downloadContexts = new Map<TransferId, DownloadTransferContext>();
	readonly uploadContexts = new Map<TransferId, UploadRetryContext>();
	readonly operationContexts = new Map<OperationId, OperationRetryContext>();
	readonly downloadTargets = new DownloadTargetReservations();
	readonly history: OperationQueueHistory;
	readonly adapter: S3Adapter;
	readonly partialRegistry: DownloadPartialRegistry;

	private readonly logger: Logger;
	private readonly archive: OperationReportArchive;
	private readonly limiter = new ConnectionOperationLimiter();
	private readonly listeners = new Set<(change?: OperationQueueChange) => void>();
	private readonly operationControllers = new Map<OperationId, AbortController>();
	private readonly abortControllers = new Map<TransferId, AbortController>();
	private readonly detailCounts = new Map<OperationId, { failed: number; skipped: number }>();
	private readonly progress = new Map<OperationId, Map<TransferItem["kind"], TransferProgress>>();
	private readonly tracked = new Map<TransferId, OperationId>();
	private retentionError?: Error;

	constructor(options: OperationQueueOptions) {
		this.adapter = options.adapter;
		this.logger = options.logger;
		this.partialRegistry = options.partialRegistry;
		this.archive = options.reportArchive;
		this.history = new OperationQueueHistory(options.historyDirectory);
	}

	onChange(listener: (change?: OperationQueueChange) => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	emit(change: OperationQueueChange = "change"): void {
		if (change !== "progress") this.retainHistory();
		for (const listener of this.listeners) {
			try {
				listener(change);
			} catch (error) {
				warnBestEffort(this.logger, "Operation queue listener failed", error);
			}
		}
	}

	runLimited<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T> {
		return this.limiter.run(connectionId, fn);
	}

	createReport(kind: OperationReport["kind"], summary: string): OperationReport {
		if (this.retentionError) throw this.retentionError;
		const report: OperationReport = {
			id: createId<"OperationId">("op"),
			kind,
			status: "queued",
			createdAt: nowIso(),
			updatedAt: nowIso(),
			summary,
			itemCount: 0,
			succeeded: 0,
			failed: 0,
			canceled: 0,
			details: [],
		};
		this.operationControllers.set(report.id, new AbortController());
		this.reports.unshift(report);
		this.emit();
		return report;
	}

	operationSignal(report: OperationReport): AbortSignal {
		return this.operationControllers.get(report.id)!.signal;
	}

	markReportRunning(report: OperationReport): void {
		if (report.status !== "queued") return;
		report.status = "running";
		report.updatedAt = nowIso();
		this.emit();
	}

	updateReportSummary(report: OperationReport, summary: string): void {
		if (isTerminalOperationStatus(report.status)) return;
		report.summary = summary;
		report.updatedAt = nowIso();
		this.emit("progress");
	}

	addReportDetail(report: OperationReport, detail: OperationDetail): void {
		if (detail.status === "failed") this.history.rememberFailedDetail(report.id, detail);
		// Append before changing the preview: an archive failure must never silently lose a result.
		this.archive.append(report.id, detail);
		let counts = this.detailCounts.get(report.id);
		if (!counts) this.detailCounts.set(report.id, (counts = { failed: 0, skipped: 0 }));
		if (detail.status === "failed") counts.failed += 1;
		if (detail.status === "skipped") counts.skipped += 1;
		report.details.push(detail);
		report.itemCount += 1;
		if (detail.status === "succeeded") report.succeeded += 1;
		if (detail.status === "failed") report.failed += 1;
		if (detail.status === "canceled") report.canceled += 1;
		this.updateRetryable(report);
		report.updatedAt = nowIso();
		if (report.details.length > REPORT_DETAIL_PREVIEW_LIMIT) {
			report.details.length = REPORT_DETAIL_PREVIEW_LIMIT;
			report.detailsArchived = true;
		}
		this.emit();
	}

	/**
	 * Records a settled transfer as a result. The transfer runners always leave a transfer
	 * succeeded, skipped, canceled or failed; the mapping only narrows `TransferStatus` to that.
	 */
	addTransferDetail(report: OperationReport, transfer: TransferItem): void {
		this.addReportDetail(report, {
			key: transfer.key,
			status:
				transfer.status === "succeeded" || transfer.status === "skipped" || transfer.status === "canceled"
					? transfer.status
					: "failed",
			message: transfer.message,
			error: transfer.error,
		});
	}

	/** Skipped results recorded so far; `report.details` only previews the first few results. */
	skippedDetailCount(report: OperationReport): number {
		return this.detailCounts.get(report.id)?.skipped ?? 0;
	}

	finishReport(report: OperationReport, options: { canceled?: boolean } = {}): void {
		const skipped = this.skippedDetailCount(report);
		report.status =
			report.failed > 0
				? "failed"
				: report.canceled > 0 || options.canceled
					? "canceled"
					: report.succeeded === 0 && skipped > 0
						? "skipped"
						: "succeeded";
		report.summary = operationFinishedSummary(report, options.canceled ? "canceled" : "finished", skipped);
		this.settleReport(report);
	}

	failReport(report: OperationReport, error: unknown, options: { countFailure?: boolean } = {}): void {
		const normalized = normalizeError(error, report.kind);
		report.status = "failed";
		if (options.countFailure ?? true) {
			report.failed += 1;
		}
		report.summary = normalized.message;
		warnBestEffort(this.logger, `Operation failed: ${report.kind}`, normalized);
		this.settleReport(report);
	}

	createTransfer(
		operationId: OperationId,
		kind: TransferItem["kind"],
		connectionId: ConnectionId,
		bucket: string,
		key: string,
	): TransferItem {
		const transfer: TransferItem = {
			id: createId<"TransferId">("transfer"),
			operationId,
			kind,
			status: "queued",
			connectionId,
			bucket,
			key,
			bytesDone: 0,
			attempts: 0,
			message: TRANSFER_STATUS_MESSAGES.queued,
		};
		this.transfers.unshift(transfer);
		this.trackTransfer(transfer);
		this.emit();
		return transfer;
	}

	/** A transfer with a registered controller is running: it is cancelable and exempt from retention. */
	setAbortController(id: TransferId, controller: AbortController): void {
		this.abortControllers.set(id, controller);
		const transfer = this.transfers.find((item) => item.id === id);
		if (transfer) this.trackTransfer(transfer);
	}

	deleteAbortController(id: TransferId): void {
		this.abortControllers.delete(id);
		const transfer = this.transfers.find((item) => item.id === id);
		if (transfer) this.updateTransferProgress(transfer);
		this.retainHistory();
	}

	transferByteProgress(operationId: OperationId, kind: TransferItem["kind"]): ByteProgress {
		const progress = this.progress.get(operationId)?.get(kind);
		if (!progress) return { done: 0 };
		for (const transfer of progress.active.keys()) this.updateTransferProgress(transfer);
		return { done: progress.done, total: progress.unknown === 0 ? progress.total : undefined };
	}

	cancelTransfer(id: TransferId): void {
		this.abortControllers.get(id)?.abort();
		const item = this.transfers.find((transfer) => transfer.id === id);
		if (item?.status === "queued") {
			markTransferCanceled(
				item,
				item.kind === "upload" ? "Canceled before upload started." : "Canceled before download started.",
			);
			this.emit();
		} else if (item?.status === "running") {
			item.status = "canceling";
			item.message = TRANSFER_STATUS_MESSAGES.cancelRequested;
			this.emit();
		}
	}

	cancelOperation(id: OperationId): void {
		this.operationControllers.get(id)?.abort();
		const report = this.reports.find((item) => item.id === id);
		if (report && !isTerminalOperationStatus(report.status)) {
			report.status = "canceling";
			report.summary = OPERATION_CANCEL_REQUESTED_SUMMARY;
			report.updatedAt = nowIso();
		}
		for (const transfer of this.transfers.filter((item) => item.operationId === id)) {
			this.cancelTransfer(transfer.id);
		}
		this.emit();
	}

	async shutdown(): Promise<void> {
		for (const id of this.operationControllers.keys()) {
			this.cancelOperation(id);
		}
		for (const controller of this.abortControllers.values()) {
			controller.abort();
		}
		await this.cleanupIncompletePartFiles();
	}

	async cleanupIncompletePartFiles(): Promise<number> {
		let removed = 0;
		for (const transfer of this.transfers) {
			removed += await this.cleanupPartFile(transfer, this.downloadContexts.get(transfer.id));
		}
		for await (const { transfer, context } of this.history.downloads()) {
			removed += await this.cleanupPartFile(transfer, context);
		}
		return removed;
	}

	async *reportDetails(id: OperationId): AsyncGenerator<OperationDetail> {
		const report = this.reports.find((item) => item.id === id);
		if (report && !report.detailsArchived) {
			yield* report.details;
		} else {
			yield* this.archive.details(id);
		}
	}

	pruneReportArchives(ids: ReadonlySet<OperationId>): void {
		this.archive.prune(new Set([...ids, ...this.reports.map((report) => report.id)]));
	}

	private settleReport(report: OperationReport): void {
		this.updateRetryable(report);
		report.updatedAt = nowIso();
		const index = this.reports.indexOf(report);
		if (index > 0) {
			this.reports.splice(index, 1);
			this.reports.unshift(report);
		}
		this.operationControllers.delete(report.id);
		this.progress.delete(report.id);
		this.emit("terminal");
	}

	private updateRetryable(report: OperationReport): void {
		if (
			report.status === "failed" &&
			this.operationContexts.has(report.id) &&
			(this.detailCounts.get(report.id)?.failed ?? 0) > 0
		) {
			report.retryable = true;
		} else {
			delete report.retryable;
		}
	}

	private trackTransfer(transfer: TransferItem): void {
		if (this.tracked.get(transfer.id) === transfer.operationId) return;
		this.tracked.set(transfer.id, transfer.operationId);
		let kinds = this.progress.get(transfer.operationId);
		if (!kinds) this.progress.set(transfer.operationId, (kinds = new Map()));
		let progress = kinds.get(transfer.kind);
		if (!progress) kinds.set(transfer.kind, (progress = { done: 0, total: 0, unknown: 0, active: new Map() }));
		progress.unknown += 1;
		progress.active.set(transfer, { done: 0 });
		this.updateTransferProgress(transfer);
	}

	private updateTransferProgress(transfer: TransferItem): void {
		const progress = this.progress.get(transfer.operationId)?.get(transfer.kind);
		const previous = progress?.active.get(transfer);
		if (!progress || !previous) return;
		progress.done += transfer.bytesDone - previous.done;
		progress.total += (transfer.bytesTotal ?? 0) - (previous.total ?? 0);
		progress.unknown += Number(transfer.bytesTotal === undefined) - Number(previous.total === undefined);
		progress.active.set(transfer, { done: transfer.bytesDone, total: transfer.bytesTotal });
		if (isTerminalOperationStatus(transfer.status)) {
			progress.active.delete(transfer);
		}
	}

	private async cleanupPartFile(transfer: TransferItem, context: DownloadTransferContext | undefined): Promise<number> {
		const ownedPart = context?.ownedPart;
		if (
			transfer.kind !== "download" ||
			transfer.status === "succeeded" ||
			transfer.status === "skipped" ||
			!ownedPart
		) {
			return 0;
		}
		try {
			return (await cleanupTransferPartFile(this.partialRegistry, ownedPart)) ? 1 : 0;
		} catch (error) {
			await this.logger
				.warn("Failed to clean incomplete download part file", { path: ownedPart.path, error })
				.catch(() => undefined);
			return 0;
		}
	}

	private retainHistory(): void {
		let terminalTransfers = 0;
		for (let index = 0; index < this.transfers.length;) {
			const transfer = this.transfers[index]!;
			if (!isTerminalOperationStatus(transfer.status) || this.abortControllers.has(transfer.id)) {
				index += 1;
				continue;
			}
			if (transfer.status === "succeeded" || transfer.status === "skipped") {
				this.downloadContexts.delete(transfer.id);
				this.uploadContexts.delete(transfer.id);
			}
			if (++terminalTransfers <= TERMINAL_TRANSFER_LIMIT) {
				index += 1;
				continue;
			}
			const context = this.downloadContexts.get(transfer.id);
			if (context?.ownedPart) {
				if (this.retentionError) return;
				try {
					this.history.rememberDownload(transfer, context);
				} catch (error) {
					// Keep the ownership context in memory, stop producers, and reject new work
					// rather than discarding partial ownership or growing without a bound.
					this.retentionError = new Error(
						"Could not retain download cleanup history. Free disk space and restart Bucky before starting more operations.",
						{ cause: error },
					);
					warnBestEffort(this.logger, this.retentionError.message, error);
					for (const controller of this.operationControllers.values()) controller.abort();
					for (const controller of this.abortControllers.values()) controller.abort();
					return;
				}
			}
			this.updateTransferProgress(transfer);
			this.tracked.delete(transfer.id);
			this.downloadContexts.delete(transfer.id);
			this.uploadContexts.delete(transfer.id);
			this.transfers.splice(index, 1);
		}
		let terminalReports = 0;
		for (let index = 0; index < this.reports.length;) {
			const report = this.reports[index]!;
			if (!isTerminalOperationStatus(report.status)) {
				index += 1;
				continue;
			}
			if (!report.retryable) this.operationContexts.delete(report.id);
			if (++terminalReports <= TERMINAL_REPORT_LIMIT) {
				index += 1;
				continue;
			}
			this.operationContexts.delete(report.id);
			this.detailCounts.delete(report.id);
			this.reports.splice(index, 1);
		}
	}
}
