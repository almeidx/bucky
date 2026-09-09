import { formatCount } from "../../shared/modelFormatting.js";
import type { ConnectionId, OperationDetail, OperationReport } from "../../shared/types.js";
import { deleteBatchDetails } from "./operationQueueDeleteBatch.js";
import type { DeleteInput } from "./operationQueueMutationInputs.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export { successfulDeleteOutcomes } from "./operationQueueDeleteBatch.js";

export interface DeleteOperationHost {
  operationSignal(report: OperationReport): AbortSignal;
  markReportRunning(report: OperationReport): void;
  updateReportSummary(report: OperationReport, summary: string): void;
  runLimited<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  addReportDetail(report: OperationReport, detail: OperationDetail): void;
  finishReport(report: OperationReport, options?: { canceled?: boolean }): void;
  failReport(report: OperationReport, error: unknown): void;
  adapter: Pick<S3Adapter, "deleteObjects" | "listObjectsRecursive">;
}

export async function runDeleteOperation(
  host: DeleteOperationHost,
  report: OperationReport,
  input: DeleteInput,
): Promise<void> {
  const signal = host.operationSignal(report);
  try {
    host.markReportRunning(report);
    const pendingKeys = [...input.keys];
    let discovered = pendingKeys.length;
    const updateProgress = (phase: "listing" | "deleting" = "listing") => {
      host.updateReportSummary(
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
      const details = await deleteBatchDetails(host, {
        batch,
        bucket: input.bucket,
        connectionId: input.connectionId,
        signal,
      });
      for (const detail of details) {
        host.addReportDetail(report, detail);
      }
      updateProgress("deleting");
    };
    updateProgress();
    for (const prefix of input.prefixes) {
      if (signal.aborted) {
        break;
      }
      host.updateReportSummary(
        report,
        `Delete running: listing ${prefix} (${formatCount(discovered)} object(s) discovered).`,
      );
      for await (const object of host.adapter.listObjectsRecursive(
        input.connectionId,
        input.bucket,
        prefix,
        { abortSignal: signal },
      )) {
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
    host.finishReport(report, { canceled: signal.aborted });
  } catch (error) {
    if (signal.aborted) {
      host.finishReport(report, { canceled: true });
    } else {
      host.failReport(report, error);
    }
  }
}
