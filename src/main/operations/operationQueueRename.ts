import { formatCount } from "../../shared/modelFormatting.js";
import type {
	DeleteObjectOutcome,
	NormalizedError,
	OperationDetail,
	OperationReport,
	RenamePlanItem,
} from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { RenameRetryContext } from "./operationQueueHistory.js";
import { remoteObjectExists } from "./operationQueueRemoteTargets.js";
import type { OperationQueueRuntime } from "./operationQueueRuntime.js";

type RenameItemResult = "continue" | "stop";

/** Items discovered under prefixes are added to `context.attemptedItems` so a retry can rebuild them. */
export async function runRenameOperation(
	runtime: OperationQueueRuntime,
	report: OperationReport,
	context: RenameRetryContext,
): Promise<void> {
	const { connectionId, plan } = context;
	const signal = runtime.operationSignal(report);
	try {
		runtime.markReportRunning(report);
		let discoveredFromPrefixes = 0;
		const operationNoun = plan.operation === "copy" ? "Copy" : "Move";
		const skippedCount = () => report.details.filter((item) => item.status === "skipped").length;
		const updateProgress = () => {
			runtime.updateReportSummary(
				report,
				`${operationNoun} running: ${formatCount(report.succeeded)} copied, ${formatCount(report.failed)} failed, ${formatCount(report.canceled)} canceled, ${formatCount(skippedCount())} skipped, ${formatCount(discoveredFromPrefixes)} discovered from prefixes.`,
			);
		};
		const runItem = (item: RenamePlanItem) => runRenameItem(runtime, report, context, item, signal, updateProgress);

		updateProgress();
		let stopped = false;
		for (const item of plan.items) {
			if ((await runItem(item)) === "stop") {
				stopped = true;
				break;
			}
		}
		if (!stopped) {
			for (const prefixItem of plan.prefixItems ?? []) {
				if (signal.aborted) {
					stopped = true;
					break;
				}
				for await (const object of runtime.adapter.listObjectsRecursive(
					connectionId,
					plan.sourceBucket,
					prefixItem.sourcePrefix,
					{ abortSignal: signal },
				)) {
					if (signal.aborted) {
						stopped = true;
						break;
					}
					discoveredFromPrefixes += 1;
					updateProgress();
					if (!object.key.startsWith(prefixItem.sourcePrefix)) {
						runtime.addReportDetail(report, {
							key: object.key,
							status: "skipped",
							message: "Skipped object outside the requested source prefix; original was left untouched.",
						});
						updateProgress();
						continue;
					}
					const item: RenamePlanItem = {
						sourceKey: object.key,
						destinationKey: `${prefixItem.destinationPrefix}${object.key.slice(prefixItem.sourcePrefix.length)}`,
						size: object.size,
						deleteOriginalAfterCopy: plan.operation === "move",
					};
					context.attemptedItems.push(item);
					if ((await runItem(item)) === "stop") {
						stopped = true;
						break;
					}
				}
				if (stopped) {
					break;
				}
			}
		}
		runtime.finishReport(report, { canceled: signal.aborted || stopped });
	} catch (error) {
		if (signal.aborted) {
			runtime.finishReport(report, { canceled: true });
		} else {
			runtime.failReport(report, error);
		}
	}
}

async function runRenameItem(
	runtime: OperationQueueRuntime,
	report: OperationReport,
	{ connectionId, plan }: RenameRetryContext,
	item: RenamePlanItem,
	signal: AbortSignal,
	updateProgress: () => void,
): Promise<RenameItemResult> {
	const operationVerb = plan.operation === "copy" ? "copy" : "move";
	const record = (
		result: RenameItemResult,
		status: OperationDetail["status"],
		message: string,
		error?: NormalizedError,
	): RenameItemResult => {
		runtime.addReportDetail(report, {
			key: item.sourceKey,
			targetKey: item.destinationKey,
			status,
			message,
			...(error === undefined ? {} : { error }),
		});
		updateProgress();
		return result;
	};
	if (signal.aborted) {
		return "stop";
	}

	let destinationAlreadyExists: boolean;
	try {
		destinationAlreadyExists = await remoteObjectExists(
			runtime.adapter,
			connectionId,
			plan.destinationBucket,
			item.destinationKey,
			signal,
		);
	} catch (error) {
		if (signal.aborted) {
			return record("stop", "canceled", "Canceled before destination conflict check finished.");
		}
		const normalized = normalizeError(error, "head destination object");
		return record(
			"continue",
			"failed",
			`Could not check destination before ${operationVerb}: ${normalized.message}`,
			normalized,
		);
	}
	if (destinationAlreadyExists && plan.remoteConflictPolicy === "skip") {
		return record("continue", "skipped", "Destination already exists; original was left untouched.");
	}
	if (destinationAlreadyExists && plan.remoteConflictPolicy === "cancel") {
		return record("stop", "canceled", `Destination already exists; ${operationVerb} canceled before copy.`);
	}
	if (signal.aborted) {
		return "stop";
	}

	const copy: { copiedDestination: boolean; canceledAfterCopy: boolean; deleteOutcome?: DeleteObjectOutcome } = {
		copiedDestination: false,
		canceledAfterCopy: false,
	};
	try {
		await runtime.runLimited(connectionId, async () => {
			const result = await runtime.adapter.copyObject({
				connectionId,
				sourceBucket: plan.sourceBucket,
				sourceKey: item.sourceKey,
				destinationBucket: plan.destinationBucket,
				destinationKey: item.destinationKey,
				...(item.size === undefined ? {} : { size: item.size }),
				...(item.deleteOriginalAfterCopy ? { captureSourceIdentity: true } : {}),
				abortSignal: signal,
			});
			copy.copiedDestination = true;
			if (item.deleteOriginalAfterCopy) {
				if (signal.aborted) {
					copy.canceledAfterCopy = true;
					return;
				}
				if (!result?.sourceIdentity) {
					throw new Error("The copy did not identify its source revision; original was retained.");
				}
				copy.deleteOutcome = await runtime.adapter.deleteCopiedSource(
					connectionId,
					plan.sourceBucket,
					item.sourceKey,
					result.sourceIdentity,
					{ abortSignal: signal },
				);
			}
		});
	} catch (error) {
		if (signal.aborted) {
			return record("stop", "canceled", "Cancel requested before move finished; original was left untouched.");
		}
		const normalized = normalizeError(error, copy.copiedDestination ? "delete original after rename" : operationVerb);
		return record(
			"continue",
			"failed",
			copy.copiedDestination
				? `Copied destination, but original delete failed: ${normalized.message}`
				: normalized.message,
			normalized,
		);
	}
	if (copy.canceledAfterCopy) {
		return record("stop", "canceled", "Cancel requested after destination copy; original was left untouched.");
	}
	if (copy.deleteOutcome?.status === "failed") {
		return record(
			"continue",
			"failed",
			`Copied destination, but original delete failed: ${copy.deleteOutcome.message}`,
			copy.deleteOutcome.error,
		);
	}
	return record(
		"continue",
		"succeeded",
		item.deleteOriginalAfterCopy
			? "Copied destination, then deleted original."
			: "Copied destination; original left untouched.",
	);
}
