import type { RenamePlanItem } from "../../shared/types.js";
import type { DeleteOperationHost } from "./operationQueueDeleteRunner.js";
import type { OperationQueueHostContext } from "./operationQueueHostContext.js";
import type { RenameOperationHost } from "./operationQueueRenameRunner.js";
import type { OperationRetryContext } from "./operationQueueRetryTypes.js";
import type { SingleObjectOperationHost } from "./operationQueueSimpleRunner.js";

export function createDeleteOperationHost(ctx: OperationQueueHostContext): DeleteOperationHost {
  return {
    operationSignal: ctx.operationSignal,
    markReportRunning: ctx.markReportRunning,
    updateReportSummary: ctx.updateReportSummary,
    runLimited: ctx.runLimited,
    addReportDetail: ctx.addReportDetail,
    finishReport: ctx.finishReport,
    failReport: ctx.failReport,
    adapter: ctx.adapter,
  };
}

export function createRenameOperationHost(
  ctx: OperationQueueHostContext,
  retryContext: Extract<OperationRetryContext, { kind: "rename" }>,
): RenameOperationHost {
  return {
    operationSignal: ctx.operationSignal,
    markReportRunning: ctx.markReportRunning,
    updateReportSummary: ctx.updateReportSummary,
    runLimited: ctx.runLimited,
    addReportDetail: ctx.addReportDetail,
    finishReport: ctx.finishReport,
    failReport: ctx.failReport,
    rememberDiscoveredItem: (item) => rememberRenameRetryItem(retryContext, item),
    adapter: ctx.adapter,
  };
}

export function createSingleObjectOperationHost(
  ctx: OperationQueueHostContext,
): SingleObjectOperationHost {
  return {
    operationSignal: ctx.operationSignal,
    markReportRunning: ctx.markReportRunning,
    runLimited: ctx.runLimited,
    addReportDetail: ctx.addReportDetail,
    finishReport: ctx.finishReport,
    failReport: ctx.failReport,
  };
}

function rememberRenameRetryItem(
  context: Extract<OperationRetryContext, { kind: "rename" }> | undefined,
  item: RenamePlanItem,
): RenamePlanItem {
  context?.attemptedItems.push(item);
  return item;
}
