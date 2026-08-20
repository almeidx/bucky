import { formatCount } from "../../shared/modelFormatting.js";
import type {
  ConnectionId,
  OperationReport,
  RenamePlan,
  RenamePlanItem,
} from "../../shared/types.js";
import { runRenameItem, type RenameItemRunnerHost } from "./operationQueueRenameItemRunner.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export interface RenameOperationHost extends RenameItemRunnerHost {
  operationSignal(report: OperationReport): AbortSignal;
  markReportRunning(report: OperationReport): void;
  updateReportSummary(report: OperationReport, summary: string): void;
  finishReport(report: OperationReport, options?: { canceled?: boolean }): void;
  failReport(report: OperationReport, error: unknown): void;
  rememberDiscoveredItem(item: RenamePlanItem): RenamePlanItem;
  adapter: RenameItemRunnerHost["adapter"] & Pick<S3Adapter, "listObjectsRecursive">;
}

export async function runRenameOperation(
  host: RenameOperationHost,
  report: OperationReport,
  connectionId: ConnectionId,
  plan: RenamePlan,
): Promise<void> {
  const signal = host.operationSignal(report);
  try {
    host.markReportRunning(report);
    let discoveredFromPrefixes = 0;
    const operationNoun = plan.operation === "copy" ? "Copy" : "Move";
    const skippedCount = () => report.details.filter((item) => item.status === "skipped").length;
    const updateProgress = () => {
      host.updateReportSummary(
        report,
        `${operationNoun} running: ${formatCount(report.succeeded)} copied, ${formatCount(report.failed)} failed, ${formatCount(report.canceled)} canceled, ${formatCount(skippedCount())} skipped, ${formatCount(discoveredFromPrefixes)} discovered from prefixes.`,
      );
    };

    updateProgress();
    let stopped = false;
    for (const item of plan.items) {
      if (
        (await runRenameItem({
          host,
          report,
          connectionId,
          plan,
          item,
          signal,
          updateProgress,
        })) === "stop"
      ) {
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
        for await (const object of host.adapter.listObjectsRecursive(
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
            host.addReportDetail(report, {
              key: object.key,
              status: "skipped",
              message:
                "Skipped object outside the requested source prefix; original was left untouched.",
            });
            updateProgress();
            continue;
          }
          const suffix = object.key.slice(prefixItem.sourcePrefix.length);
          if (
            (await runRenameItem({
              host,
              report,
              connectionId,
              plan,
              item: host.rememberDiscoveredItem({
                sourceKey: object.key,
                destinationKey: `${prefixItem.destinationPrefix}${suffix}`,
                size: object.size,
                deleteOriginalAfterCopy: plan.operation === "move",
              }),
              signal,
              updateProgress,
            })) === "stop"
          ) {
            stopped = true;
            break;
          }
        }
        if (stopped) {
          break;
        }
      }
    }
    host.finishReport(report, { canceled: signal.aborted || stopped });
  } catch (error) {
    if (signal.aborted) {
      host.finishReport(report, { canceled: true });
    } else {
      host.failReport(report, error);
    }
  }
}
