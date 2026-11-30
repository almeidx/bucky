import { formatCount } from "../../shared/modelFormatting.js";
import type { OperationReport, TransferItem } from "../../shared/types.js";
import type { UploadOperationRetryContext, UploadRetryContext } from "./operationQueueHistory.js";
import { formatByteProgress, markTransferCanceled, type OperationQueueRuntime } from "./operationQueueRuntime.js";
import { OperationQueueTransferWork } from "./operationQueueTransferWork.js";
import { discoverUploadItems, type UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import { runUploadTransfer } from "./operationQueueUploadRunner.js";

/** Uploads `retryItems` when given, otherwise everything found under the request's local paths. */
export async function runUploadOperation(
	runtime: OperationQueueRuntime,
	report: OperationReport,
	context: UploadOperationRetryContext,
	retryItems?: AsyncIterable<UploadPlanItem> | Iterable<UploadPlanItem>,
): Promise<void> {
	const request = context.input;
	const signal = runtime.operationSignal(report);
	const work = new OperationQueueTransferWork();
	try {
		runtime.markReportRunning(report);
		let queued = 0;
		const updateProgress = () => {
			runtime.updateReportSummary(
				report,
				`Upload running: ${formatCount(queued)} queued, ${formatCount(report.succeeded)} complete, ${formatByteProgress(runtime.transferByteProgress(report.id, "upload"))} uploaded.`,
			);
		};
		const enqueue = async (item: UploadPlanItem): Promise<void> => {
			const transfer = runtime.createTransfer(report.id, "upload", request.connectionId, request.bucket, item.key);
			transfer.bytesTotal = item.size;
			const transferContext: UploadRetryContext = { request, item };
			runtime.uploadContexts.set(transfer.id, transferContext);
			await runtime.runLimited(request.connectionId, async () => {
				await runQueuedUploadTransfer(runtime, signal, transfer, transferContext, updateProgress);
				if (transfer.status === "failed") {
					context.rememberFailedItem(item);
				}
				runtime.addTransferDetail(report, transfer);
				updateProgress();
			});
		};
		updateProgress();
		for await (const item of retryItems ?? discoverUploadItems(request, signal)) {
			if (signal.aborted) {
				break;
			}
			queued += 1;
			work.add(enqueue(item));
			updateProgress();
			await work.waitForCapacity();
			if (signal.aborted) {
				break;
			}
		}
		if (queued === 0) {
			runtime.updateReportSummary(report, "Upload finished: no files found.");
		}
		await work.finish();
		runtime.finishReport(report, { canceled: signal.aborted });
	} catch (error) {
		await work.drain();
		if (signal.aborted) {
			runtime.finishReport(report, { canceled: true });
		} else {
			runtime.failReport(report, error);
		}
	}
}

export async function runUploadTransferRetry(
	runtime: OperationQueueRuntime,
	report: OperationReport,
	transfer: TransferItem,
	context: UploadRetryContext,
): Promise<void> {
	const signal = runtime.operationSignal(report);
	runtime.markReportRunning(report);
	await runtime.runLimited(transfer.connectionId, async () => {
		await runQueuedUploadTransfer(runtime, signal, transfer, context);
		runtime.addTransferDetail(report, transfer);
		runtime.finishReport(report, { canceled: signal.aborted });
	});
}

async function runQueuedUploadTransfer(
	runtime: OperationQueueRuntime,
	operationSignal: AbortSignal,
	transfer: TransferItem,
	context: UploadRetryContext,
	onProgress?: () => void,
): Promise<void> {
	if (operationSignal.aborted || transfer.status === "canceled") {
		markTransferCanceled(transfer, "Canceled before upload started.");
	} else {
		await runUploadTransfer(runtime, {
			transfer,
			request: context.request,
			item: context.item,
			operationSignal,
			onProgress,
		});
	}
}
