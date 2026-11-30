import { SINGLE_COPY_LIMIT_BYTES } from "../../shared/constants.js";
import { validateObjectTags } from "../../shared/modelMetadata.js";
import type {
	ConnectionId,
	OperationDetail,
	OperationId,
	OperationReport,
	RenamePlan,
	RenamePlanItem,
	TransferId,
	TransferItem,
} from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { Logger } from "../logging/logger.js";
import { normalizeRequiredString } from "../normalization.js";
import type { OperationReportArchive } from "../reports/operationReportArchive.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { runDeleteOperation } from "./operationQueueDelete.js";
import { runDownloadOperation, runDownloadTransferRetry } from "./operationQueueDownload.js";
import type { DownloadPartialRegistry } from "./operationQueueDownloadPartFiles.js";
import type {
	OperationRetryContext,
	RenameRetryContext,
	UploadOperationRetryContext,
} from "./operationQueueHistory.js";
import {
	normalizeDeleteInput,
	normalizeDownloadInput,
	normalizeMetadataRewriteInput,
	normalizeRenamePlan,
	normalizeTagEditInput,
	normalizeUploadInput,
} from "./operationQueueInputs.js";
import { runRenameOperation } from "./operationQueueRename.js";
import { type OperationQueueChange, OperationQueueRuntime } from "./operationQueueRuntime.js";
import { runUploadOperation, runUploadTransferRetry } from "./operationQueueUpload.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";

/** Entry points validate untrusted input, queue a report and return it while the work runs in the background. */
export class OperationQueue {
	readonly transfers: TransferItem[];
	readonly reports: OperationReport[];
	private readonly runtime: OperationQueueRuntime;

	constructor(
		adapter: S3Adapter,
		logger: Logger,
		partialRegistry?: DownloadPartialRegistry,
		reportArchive?: OperationReportArchive,
		historyDirectory?: string,
	) {
		this.runtime = new OperationQueueRuntime({ adapter, logger, partialRegistry, reportArchive, historyDirectory });
		this.transfers = this.runtime.transfers;
		this.reports = this.runtime.reports;
	}

	onChange(listener: (change?: OperationQueueChange) => void): () => void {
		return this.runtime.onChange(listener);
	}

	async startDownload(request: unknown): Promise<OperationReport> {
		const normalized = normalizeDownloadInput(request);
		return this.start("download", "Download queued.", (report) =>
			runDownloadOperation(this.runtime, report, normalized),
		);
	}

	async startUpload(request: unknown): Promise<OperationReport> {
		const normalized = normalizeUploadInput(request);
		return this.start("upload", "Upload queued.", (report) => {
			const context = this.runtime.history.uploadRetryContext(report.id, normalized);
			this.runtime.operationContexts.set(report.id, context);
			return runUploadOperation(this.runtime, report, context);
		});
	}

	async startDelete(input: unknown): Promise<OperationReport> {
		const normalized = normalizeDeleteInput(input);
		return this.start("delete", "Delete queued.", (report) => {
			this.runtime.operationContexts.set(report.id, { kind: "delete", input: normalized });
			return runDeleteOperation(this.runtime, report, normalized);
		});
	}

	async startRename(connectionId: unknown, plan: unknown): Promise<OperationReport> {
		const normalizedConnectionId = normalizeRequiredString(connectionId, "Connection id") as ConnectionId;
		const normalizedPlan = normalizeRenamePlan(plan);
		const copy = normalizedPlan.operation === "copy";
		return this.start(copy ? "copy" : "rename", copy ? "Copy queued." : "Move queued.", (report) => {
			const context: RenameRetryContext = {
				kind: "rename",
				connectionId: normalizedConnectionId,
				plan: normalizedPlan,
				attemptedItems: [...normalizedPlan.items],
			};
			this.runtime.operationContexts.set(report.id, context);
			return runRenameOperation(this.runtime, report, context);
		});
	}

	async startTagEdit(input: unknown): Promise<OperationReport> {
		const normalized = normalizeTagEditInput(input);
		const warnings = validateObjectTags(normalized.tags);
		if (warnings.length > 0) {
			throw new Error(warnings.join(" "));
		}
		return this.start("tag-edit", "Tag edit queued.", (report) => {
			this.runtime.operationContexts.set(report.id, { kind: "tag-edit", input: normalized });
			return runSingleObjectOperation(this.runtime, report, normalized.connectionId, normalized.key, async (signal) => {
				await this.runtime.adapter.putTags(
					normalized.connectionId,
					normalized.bucket,
					normalized.key,
					normalized.tags,
					{
						abortSignal: signal,
					},
				);
				return "Tags updated.";
			});
		});
	}

	async startMetadataRewrite(input: unknown): Promise<OperationReport> {
		const normalized = normalizeMetadataRewriteInput(input);
		return this.start("metadata-rewrite", "Metadata rewrite queued.", (report) => {
			this.runtime.operationContexts.set(report.id, { kind: "metadata-rewrite", input: normalized });
			return runSingleObjectOperation(this.runtime, report, normalized.connectionId, normalized.key, async (signal) => {
				await this.runtime.adapter.rewriteMetadata({ ...normalized, abortSignal: signal });
				return "Metadata rewritten server-side.";
			});
		});
	}

	cancelTransfer(id: TransferId): void {
		this.runtime.cancelTransfer(id);
	}

	cancelOperation(id: OperationId): void {
		this.runtime.cancelOperation(id);
	}

	async shutdown(): Promise<void> {
		await this.runtime.shutdown();
	}

	async cleanupIncompletePartFiles(): Promise<number> {
		return this.runtime.cleanupIncompletePartFiles();
	}

	async retryTransfer(id: TransferId): Promise<OperationReport> {
		const transfer = this.transfers.find((item) => item.id === id);
		const downloadContext = this.runtime.downloadContexts.get(id);
		const uploadContext = this.runtime.uploadContexts.get(id);
		if (
			!transfer ||
			((transfer.kind !== "download" || !downloadContext) && (transfer.kind !== "upload" || !uploadContext))
		) {
			throw new Error("Transfer cannot be retried.");
		}
		if (transfer.status !== "failed" && transfer.status !== "canceled") {
			throw new Error("Only failed or canceled transfers can be retried.");
		}
		return this.start(transfer.kind, "Retry queued.", (report) => {
			transfer.operationId = report.id;
			transfer.status = "queued";
			transfer.message = "Retry queued.";
			transfer.error = undefined;
			transfer.startedAt = undefined;
			transfer.completedAt = undefined;
			transfer.bytesDone = 0;
			transfer.bytesTotal = undefined;
			this.runtime.emit();
			return transfer.kind === "upload"
				? runUploadTransferRetry(this.runtime, report, transfer, uploadContext!)
				: runDownloadTransferRetry(this.runtime, report, transfer, downloadContext!);
		});
	}

	async retryOperation(id: OperationId): Promise<OperationReport> {
		const report = this.reports.find((item) => item.id === id);
		const context = this.runtime.operationContexts.get(id);
		if (!report) {
			throw new Error("Operation report cannot be retried.");
		}
		if (report.status !== "failed") {
			throw new Error("Only failed operation reports can be retried.");
		}
		if (!context) {
			throw new Error("Operation report cannot be retried.");
		}
		if (report.retryable !== true) {
			throw new Error("Operation report is no longer retryable.");
		}
		// Claim the action before any archive I/O so concurrent clicks cannot launch duplicates.
		this.runtime.operationContexts.delete(id);
		try {
			// Upload retries stream their private failed-item spool directly. Other operation retries
			// preserve exact keys from private context rather than using redacted export details.
			const streamedUpload = report.detailsArchived && context.kind === "upload";
			const failedDetails: OperationDetail[] = [];
			if (!streamedUpload) {
				if (report.detailsArchived) {
					for await (const detail of this.runtime.history.failedDetails(id)) failedDetails.push(detail);
				} else {
					failedDetails.push(...report.details.filter((detail) => detail.status === "failed"));
				}
				if (failedDetails.length === 0) {
					throw new Error("Operation report has no failed items to retry.");
				}
			}
			const replacement = await this.launchOperationRetry(context, failedDetails);
			delete report.retryable;
			this.runtime.emit();
			return replacement;
		} catch (error) {
			this.runtime.operationContexts.set(id, context);
			throw error;
		}
	}

	reportDetails(id: OperationId): AsyncGenerator<OperationDetail> {
		return this.runtime.reportDetails(id);
	}

	pruneReportArchives(ids: ReadonlySet<OperationId>): void {
		this.runtime.pruneReportArchives(ids);
	}

	private start(
		kind: OperationReport["kind"],
		summary: string,
		run: (report: OperationReport) => Promise<void>,
	): OperationReport {
		const report = this.runtime.createReport(kind, summary);
		void run(report);
		// The runner keeps mutating the live report; callers get the state it was queued in.
		return structuredClone(report);
	}

	private launchOperationRetry(
		context: OperationRetryContext,
		failedDetails: OperationDetail[],
	): Promise<OperationReport> {
		if (context.kind === "upload") {
			return this.retryUploadOperation(context, failedDetails);
		}
		if (context.kind === "delete") {
			return this.startDelete({
				...context.input,
				keys: failedDetails.map((detail) => detail.key),
				prefixes: [],
			});
		}
		if (context.kind === "rename") {
			return this.startRename(
				context.connectionId,
				renameRetryPlan(context.plan, context.attemptedItems, failedDetails),
			);
		}
		if (context.kind === "tag-edit") {
			return this.startTagEdit(context.input);
		}
		return this.startMetadataRewrite(context.input);
	}

	private async retryUploadOperation(
		context: UploadOperationRetryContext,
		failedDetails: OperationDetail[],
	): Promise<OperationReport> {
		let items: AsyncIterable<UploadPlanItem> | UploadPlanItem[];
		if (failedDetails.length === 0) {
			items = context.failedItems();
		} else {
			// Retry each failed detail once, with the first spooled item for its key.
			const itemsByKey = new Map<string, UploadPlanItem>();
			const keys = new Set(failedDetails.map((detail) => detail.key));
			for await (const item of context.failedItems()) {
				if (keys.has(item.key) && !itemsByKey.has(item.key)) itemsByKey.set(item.key, item);
			}
			items = failedDetails.flatMap((detail) => itemsByKey.get(detail.key) ?? []);
			if (items.length === 0) {
				throw new Error("Upload report has no failed file uploads to retry.");
			}
		}
		return this.start("upload", "Upload retry queued.", (report) => {
			const retryContext = this.runtime.history.uploadRetryContext(report.id, context.input);
			this.runtime.operationContexts.set(report.id, retryContext);
			return runUploadOperation(this.runtime, report, retryContext, items);
		});
	}
}

async function runSingleObjectOperation(
	runtime: OperationQueueRuntime,
	report: OperationReport,
	connectionId: ConnectionId,
	key: string,
	run: (signal: AbortSignal) => Promise<string>,
): Promise<void> {
	const signal = runtime.operationSignal(report);
	const finishCanceled = (message: string) => {
		runtime.addReportDetail(report, { key, status: "canceled", message });
		runtime.finishReport(report, { canceled: true });
	};
	try {
		runtime.markReportRunning(report);
		if (signal.aborted) {
			finishCanceled("Canceled before operation started.");
			return;
		}
		const message = await runtime.runLimited(connectionId, async () => (signal.aborted ? undefined : run(signal)));
		if (message === undefined) {
			finishCanceled("Canceled before operation started.");
			return;
		}
		runtime.addReportDetail(report, { key, status: "succeeded", message });
		runtime.finishReport(report);
	} catch (error) {
		if (signal.aborted) {
			finishCanceled("Canceled before operation finished.");
		} else {
			const normalized = normalizeError(error, report.kind);
			runtime.addReportDetail(report, {
				key,
				status: "failed",
				message: normalized.message,
				error: normalized,
			});
			runtime.failReport(report, normalized, { countFailure: false });
		}
	}
}

function renameRetryPlan(
	plan: RenamePlan,
	attemptedItems: RenamePlanItem[],
	failedDetails: OperationDetail[],
): RenamePlan {
	const items = failedDetails.flatMap((detail) => {
		if (!detail.targetKey) {
			return [];
		}
		const attempted = attemptedItems.find(
			(item) => item.sourceKey === detail.key && item.destinationKey === detail.targetKey,
		);
		const retryItem: RenamePlanItem = {
			sourceKey: detail.key,
			destinationKey: detail.targetKey,
			deleteOriginalAfterCopy: attempted?.deleteOriginalAfterCopy ?? plan.operation === "move",
		};
		if (attempted?.size !== undefined) {
			retryItem.size = attempted.size;
		}
		return [retryItem];
	});
	if (items.length === 0) {
		throw new Error("Rename report has no failed object moves to retry.");
	}
	return {
		...plan,
		items,
		prefixItems: [],
		requiresMultipartCopy: items.some((item) => (item.size ?? 0) > SINGLE_COPY_LIMIT_BYTES),
	};
}
