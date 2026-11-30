import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { nowIso } from "../../shared/modelDefaults.js";
import { TRANSFER_STATUS_MESSAGES } from "../../shared/modelOperationText.js";
import type { TransferItem, UploadRequest } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { resolveRemoteUploadTarget } from "./operationQueueRemoteTargets.js";
import {
	completeCanceledTransfer,
	completeSkippedTransfer,
	type OperationQueueRuntime,
} from "./operationQueueRuntime.js";
import { progressTransform } from "./operationQueueTransferBodyStreams.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";

export async function runUploadTransfer(
	runtime: OperationQueueRuntime,
	input: {
		transfer: TransferItem;
		request: UploadRequest;
		item: UploadPlanItem;
		operationSignal: AbortSignal;
		onProgress?: () => void;
	},
): Promise<void> {
	const { transfer, request, item, operationSignal, onProgress } = input;
	const controller = new AbortController();
	const signal = AbortSignal.any([controller.signal, operationSignal]);
	// Preserve the first observed failure or user cancellation across asynchronous cleanup.
	const terminal: { outcome?: { status: "canceled" } | { status: "failed"; error: unknown } } = {};
	const recordCancellation = () => {
		terminal.outcome ??= { status: "canceled" };
	};
	const recordFailure = (error: unknown) => {
		return (terminal.outcome ??= { status: "failed", error });
	};
	signal.addEventListener("abort", recordCancellation, { once: true });
	if (signal.aborted) {
		recordCancellation();
	}
	runtime.setAbortController(transfer.id, controller);
	try {
		signal.throwIfAborted();
		transfer.status = "running";
		transfer.startedAt = nowIso();
		transfer.attempts += 1;
		transfer.bytesDone = 0;
		transfer.bytesTotal = item.size;
		transfer.message = TRANSFER_STATUS_MESSAGES.uploading;
		runtime.emit();
		const conflict = await resolveRemoteUploadTarget(runtime.adapter, request, item.key, signal);
		signal.throwIfAborted();
		if (conflict.status === "skip") {
			completeSkippedTransfer(transfer, conflict.message);
			runtime.emit();
			return;
		}
		if (conflict.status === "cancel") {
			completeCanceledTransfer(transfer, conflict.message);
			runtime.emit();
			return;
		}
		// Cleanup aborts must not turn a source/provider failure into user cancellation.
		const cleanupController = new AbortController();
		const uploadSignal = AbortSignal.any([signal, cleanupController.signal]);
		const source = createReadStream(item.path);
		const body = progressTransform((bytes) => {
			transfer.bytesDone += bytes;
			onProgress?.();
			runtime.emit("progress");
		});
		// A pipeline can observe a stream error before its close handlers let it reject.
		source.on("error", recordFailure);
		body.on("error", recordFailure);
		const streaming = pipeline(source, body, { signal: uploadSignal }).catch((error: unknown) => {
			recordFailure(error);
			throw error;
		});
		const uploading = Promise.resolve()
			.then(() =>
				runtime.adapter.putObject({
					connectionId: request.connectionId,
					bucket: request.bucket,
					key: item.key,
					body,
					size: item.size,
					abortSignal: uploadSignal,
				}),
			)
			.catch((error: unknown) => {
				recordFailure(error);
				throw error;
			});
		try {
			await Promise.all([streaming, uploading]);
		} catch (error) {
			cleanupController.abort(terminal.outcome?.status === "failed" ? terminal.outcome.error : error);
			// Keep the initiating error, and wait for both the file and request to close.
			await Promise.allSettled([streaming, uploading]);
			throw error;
		} finally {
			source.off("error", recordFailure);
			body.off("error", recordFailure);
			source.destroy();
			body.destroy();
		}
		signal.throwIfAborted();
		transfer.status = "succeeded";
		transfer.bytesDone = item.size;
		transfer.message = TRANSFER_STATUS_MESSAGES.uploadComplete;
		transfer.completedAt = nowIso();
		runtime.emit();
	} catch (error) {
		const outcome = recordFailure(error);
		if (outcome.status === "canceled") {
			completeCanceledTransfer(transfer);
		} else {
			transfer.status = "failed";
			transfer.error = normalizeError(outcome.error, "upload object");
			transfer.message = transfer.error.message;
			transfer.completedAt = nowIso();
		}
		runtime.emit();
	} finally {
		signal.removeEventListener("abort", recordCancellation);
		runtime.deleteAbortController(transfer.id);
	}
}
