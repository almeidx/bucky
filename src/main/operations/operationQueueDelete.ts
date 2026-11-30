import { formatCount } from "../../shared/modelFormatting.js";
import type { DeleteObjectOutcome, OperationDetail, OperationReport } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { DeleteInput } from "./operationQueueInputs.js";
import type { OperationQueueRuntime } from "./operationQueueRuntime.js";

export async function runDeleteOperation(
	runtime: OperationQueueRuntime,
	report: OperationReport,
	input: DeleteInput,
): Promise<void> {
	const signal = runtime.operationSignal(report);
	try {
		runtime.markReportRunning(report);
		const pendingKeys = [...input.keys];
		let discovered = pendingKeys.length;
		const updateProgress = (phase: "listing" | "deleting" = "listing") => {
			runtime.updateReportSummary(
				report,
				phase === "listing"
					? `Delete running: ${formatCount(discovered)} object(s) discovered, ${formatCount(report.succeeded)} deleted.`
					: `Delete running: deleting ${formatCount(report.succeeded)} of ${formatCount(discovered)} discovered object(s).`,
			);
		};
		const flushPending = async (): Promise<void> => {
			if (pendingKeys.length === 0 || signal.aborted) {
				return;
			}
			const batch = pendingKeys.splice(0, 1000);
			updateProgress("deleting");
			for (const detail of await deleteBatchDetails(runtime, input, batch, signal)) {
				runtime.addReportDetail(report, detail);
			}
			updateProgress("deleting");
		};
		updateProgress();
		for (const prefix of input.prefixes) {
			if (signal.aborted) {
				break;
			}
			runtime.updateReportSummary(
				report,
				`Delete running: listing ${prefix} (${formatCount(discovered)} object(s) discovered).`,
			);
			for await (const object of runtime.adapter.listObjectsRecursive(input.connectionId, input.bucket, prefix, {
				abortSignal: signal,
			})) {
				if (signal.aborted) {
					break;
				}
				pendingKeys.push(object.key);
				discovered += 1;
				if (pendingKeys.length >= 1000) {
					await flushPending();
				}
				updateProgress();
			}
		}
		while (pendingKeys.length > 0 && !signal.aborted) {
			await flushPending();
		}
		runtime.finishReport(report, { canceled: signal.aborted });
	} catch (error) {
		if (signal.aborted) {
			runtime.finishReport(report, { canceled: true });
		} else {
			runtime.failReport(report, error);
		}
	}
}

async function deleteBatchDetails(
	runtime: OperationQueueRuntime,
	input: DeleteInput,
	batch: string[],
	signal: AbortSignal,
): Promise<OperationDetail[]> {
	try {
		const outcomes: DeleteObjectOutcome[] =
			(await runtime.runLimited(input.connectionId, async () =>
				runtime.adapter.deleteObjects(input.connectionId, input.bucket, batch, { abortSignal: signal }),
			)) ?? batch.map((key) => ({ key, status: "succeeded", message: "Delete request completed." }));
		return outcomes.map((outcome) => ({
			key: outcome.key,
			status: outcome.status,
			message: outcome.message,
			error: outcome.error,
		}));
	} catch (error) {
		const normalized = normalizeError(error, "delete");
		return batch.map((key) =>
			signal.aborted
				? {
						key,
						status: "canceled" as const,
						message: "Canceled before delete batch finished.",
					}
				: {
						key,
						status: "failed" as const,
						message: normalized.message,
						error: normalized,
					},
		);
	}
}
