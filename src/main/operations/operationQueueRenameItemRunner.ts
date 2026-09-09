import type {
  ConnectionId,
  OperationDetail,
  OperationReport,
  RenamePlan,
  RenamePlanItem,
} from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { checkRenameItemDestinationConflict } from "./operationQueueRenameConflictCheck.js";
import {
  copyRenameItemDestination,
  createRenameItemCopyState,
} from "./operationQueueRenameItemCopy.js";
import {
  renameCanceledAfterCopyDetail,
  renameCopyCanceledDetail,
  renameCopyFailedDetail,
  renameDeleteOutcomeFailedDetail,
  renameSucceededDetail,
} from "./operationQueueRenameItemDetails.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export type RenameItemResult = "continue" | "stop";

export interface RenameItemRunnerHost {
  runLimited<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  addReportDetail(report: OperationReport, detail: OperationDetail): void;
  adapter: Pick<S3Adapter, "copyObject" | "deleteCopiedSource" | "headObject">;
}

export async function runRenameItem(input: {
  host: RenameItemRunnerHost;
  report: OperationReport;
  connectionId: ConnectionId;
  plan: RenamePlan;
  item: RenamePlanItem;
  signal: AbortSignal;
  updateProgress(): void;
}): Promise<RenameItemResult> {
  const { host, report, connectionId, plan, item, signal, updateProgress } = input;
  const operationVerb = plan.operation === "copy" ? "copy" : "move";
  if (signal.aborted) {
    return "stop";
  }
  const conflictResult = await checkRenameItemDestinationConflict({
    connectionId,
    host,
    item,
    operationVerb,
    plan,
    report,
    signal,
    updateProgress,
  });
  if (conflictResult !== "ready") {
    return conflictResult;
  }
  if (signal.aborted) {
    return "stop";
  }
  const copyState = createRenameItemCopyState();
  try {
    await copyRenameItemDestination({
      connectionId,
      host,
      item,
      plan,
      signal,
      state: copyState,
    });
  } catch (error) {
    if (signal.aborted) {
      host.addReportDetail(report, renameCopyCanceledDetail(item));
      updateProgress();
      return "stop";
    }
    const normalized = normalizeError(
      error,
      copyState.copiedDestination ? "delete original after rename" : operationVerb,
    );
    host.addReportDetail(
      report,
      renameCopyFailedDetail(item, normalized, copyState.copiedDestination),
    );
    updateProgress();
    return "continue";
  }
  if (copyState.canceledAfterCopy) {
    host.addReportDetail(report, renameCanceledAfterCopyDetail(item));
    updateProgress();
    return "stop";
  }
  if (copyState.deleteOutcome?.status === "failed") {
    host.addReportDetail(report, renameDeleteOutcomeFailedDetail(item, copyState.deleteOutcome));
    updateProgress();
    return "continue";
  }
  host.addReportDetail(report, renameSucceededDetail(item));
  updateProgress();
  return "continue";
}
