import type {
  ConnectionId,
  OperationReport,
  RenamePlan,
  RenamePlanItem,
} from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import {
  renameDestinationCheckCanceledDetail,
  renameDestinationCheckFailedDetail,
  renameDestinationExistsCanceledDetail,
  renameDestinationExistsSkippedDetail,
  type RenameOperationVerb,
} from "./operationQueueRenameItemDetails.js";
import type { RenameItemResult, RenameItemRunnerHost } from "./operationQueueRenameItemRunner.js";
import { remoteObjectExists } from "./operationQueueRemoteTargets.js";

export type RenameDestinationConflictResult = RenameItemResult | "ready";

export async function checkRenameItemDestinationConflict(input: {
  host: RenameItemRunnerHost;
  report: OperationReport;
  connectionId: ConnectionId;
  plan: RenamePlan;
  item: RenamePlanItem;
  operationVerb: RenameOperationVerb;
  signal: AbortSignal;
  updateProgress(): void;
}): Promise<RenameDestinationConflictResult> {
  const { host, report, connectionId, plan, item, operationVerb, signal, updateProgress } = input;
  let destinationAlreadyExists = false;
  try {
    destinationAlreadyExists = await remoteObjectExists(
      host.adapter,
      connectionId,
      plan.destinationBucket,
      item.destinationKey,
      signal,
    );
  } catch (error) {
    if (signal.aborted) {
      host.addReportDetail(report, renameDestinationCheckCanceledDetail(item));
      updateProgress();
      return "stop";
    }
    const normalized = normalizeError(error, "head destination object");
    host.addReportDetail(
      report,
      renameDestinationCheckFailedDetail(item, operationVerb, normalized),
    );
    updateProgress();
    return "continue";
  }

  if (!destinationAlreadyExists) {
    return "ready";
  }
  if (plan.remoteConflictPolicy === "skip") {
    host.addReportDetail(report, renameDestinationExistsSkippedDetail(item));
    updateProgress();
    return "continue";
  }
  if (plan.remoteConflictPolicy === "cancel") {
    host.addReportDetail(report, renameDestinationExistsCanceledDetail(item, operationVerb));
    updateProgress();
    return "stop";
  }
  return "ready";
}
