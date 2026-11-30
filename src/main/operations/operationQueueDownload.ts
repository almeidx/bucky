import { formatCount } from "../../shared/modelFormatting.js";
import { downloadSelectionRoot } from "../../shared/modelLocalPaths.js";
import type { DownloadRequest, OperationReport, TransferItem } from "../../shared/types.js";
import { DownloadDirectory } from "./operationQueueDownloadDirectory.js";
import { runDownloadTransfer } from "./operationQueueDownloadRunner.js";
import type { DownloadTransferContext } from "./operationQueueHistory.js";
import { formatByteProgress, markTransferCanceled, type OperationQueueRuntime } from "./operationQueueRuntime.js";
import { OperationQueueTransferWork } from "./operationQueueTransferWork.js";

export async function runDownloadOperation(
	runtime: OperationQueueRuntime,
	report: OperationReport,
	request: DownloadRequest,
): Promise<void> {
	const signal = runtime.operationSignal(report);
	const work = new OperationQueueTransferWork();
	try {
		runtime.markReportRunning(report);
		const destination = request.destination;
		if (!destination) {
			throw new Error("No download destination selected.");
		}
		if (request.destinationKind === "file" && (request.keys.length !== 1 || request.prefixes.length > 0)) {
			throw new Error("Exact file destinations are only valid for a single object download.");
		}
		const stripPrefix = request.pathLayout === "bucket" ? "" : downloadSelectionRoot(request.keys, request.prefixes);
		const directory = request.destinationKind === "file" ? undefined : new DownloadDirectory(destination);
		await directory?.resolveRoot();
		let queued = 0;
		let discoveredFromPrefixes = 0;
		const updateProgress = () => {
			const complete = formatCount(report.succeeded);
			const bytes = formatByteProgress(runtime.transferByteProgress(report.id, "download"));
			runtime.updateReportSummary(
				report,
				request.prefixes.length > 0
					? `Download running: ${formatCount(queued)} queued, ${formatCount(discoveredFromPrefixes)} discovered from prefixes, ${complete} complete, ${bytes} downloaded. Prefix totals are still being discovered.`
					: `Download running: ${formatCount(queued)} queued, ${complete} complete, ${bytes} downloaded.`,
			);
		};
		const enqueue = async (key: string): Promise<void> => {
			const transfer = runtime.createTransfer(report.id, "download", request.connectionId, request.bucket, key);
			const context: DownloadTransferContext = { request, destinationRoot: destination, stripPrefix, directory };
			runtime.downloadContexts.set(transfer.id, context);
			await runtime.runLimited(request.connectionId, async () => {
				await runQueuedDownloadTransfer(runtime, signal, { transfer, context, onProgress: updateProgress });
				runtime.addTransferDetail(report, transfer);
				updateProgress();
			});
		};
		updateProgress();
		for (const key of request.keys) {
			if (signal.aborted) {
				break;
			}
			queued += 1;
			work.add(enqueue(key));
			updateProgress();
			await work.waitForCapacity();
			if (signal.aborted) {
				break;
			}
		}
		for (const prefix of request.prefixes) {
			if (signal.aborted) {
				break;
			}
			runtime.updateReportSummary(
				report,
				`Download running: listing ${prefix} (${formatCount(discoveredFromPrefixes)} discovered from prefixes). Prefix totals are still being discovered.`,
			);
			for await (const object of runtime.adapter.listObjectsRecursive(request.connectionId, request.bucket, prefix, {
				abortSignal: signal,
			})) {
				if (signal.aborted) {
					break;
				}
				if (!object.key.startsWith(prefix)) {
					runtime.addReportDetail(report, {
						key: object.key,
						status: "skipped",
						message: "Skipped object outside requested prefix.",
					});
					updateProgress();
					continue;
				}
				queued += 1;
				discoveredFromPrefixes += 1;
				work.add(enqueue(object.key));
				updateProgress();
				await work.waitForCapacity();
				if (signal.aborted) {
					break;
				}
			}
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

export async function runDownloadTransferRetry(
	runtime: OperationQueueRuntime,
	report: OperationReport,
	transfer: TransferItem,
	context: DownloadTransferContext,
): Promise<void> {
	const signal = runtime.operationSignal(report);
	runtime.markReportRunning(report);
	await runtime.runLimited(transfer.connectionId, async () => {
		await runQueuedDownloadTransfer(runtime, signal, {
			transfer,
			context,
			preferredDestination: transfer.destination,
		});
		runtime.addTransferDetail(report, transfer);
		runtime.finishReport(report, { canceled: signal.aborted });
	});
}

async function runQueuedDownloadTransfer(
	runtime: OperationQueueRuntime,
	operationSignal: AbortSignal,
	input: Parameters<typeof runDownloadTransfer>[1],
): Promise<void> {
	if (operationSignal.aborted || input.transfer.status === "canceled") {
		markTransferCanceled(input.transfer, "Canceled before download started.");
	} else {
		await runDownloadTransfer(runtime, input);
	}
}
