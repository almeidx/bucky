import type { ConnectionId, OperationReport } from "../../shared/types.js";
import {
  createDeleteOperationHost,
  createDownloadOperationHost,
  createRenameOperationHost,
  createUploadOperationHost,
  type OperationQueueHostContext,
} from "./operationQueueHosts.js";
import { normalizeDeleteInput } from "./operationQueueMutationInputs.js";
import { normalizeRenamePlan } from "./operationQueueRenameInputs.js";
import { normalizeDownloadInput, normalizeUploadInput } from "./operationQueueTransferInputs.js";
import { runDeleteOperation } from "./operationQueueDeleteRunner.js";
import { runDownloadOperation } from "./operationQueueDownloadOperation.js";
import { runRenameOperation } from "./operationQueueRenameRunner.js";
import type { OperationRetryContext } from "./operationQueueRetryTypes.js";
export {
  startMetadataRewriteOperation,
  startTagEditOperation,
} from "./operationQueueSingleObjectStarters.js";
import { runUploadOperation } from "./operationQueueUploadOperation.js";

export async function startDownloadOperation(
  ctx: OperationQueueHostContext,
  request: unknown,
): Promise<OperationReport> {
  const normalized = normalizeDownloadInput(request);
  const report = ctx.createReport("download", "Download queued.");
  void runDownloadOperation(createDownloadOperationHost(ctx), report, normalized);
  return structuredClone(report);
}

export async function startUploadOperation(
  ctx: OperationQueueHostContext,
  request: unknown,
): Promise<OperationReport> {
  const normalized = normalizeUploadInput(request);
  const report = ctx.createReport("upload", "Upload queued.");
  const context: OperationRetryContext = ctx.uploadRetryContext?.(report.id, normalized) ?? {
    kind: "upload",
    input: normalized,
    attemptedItems: [],
  };
  ctx.operationContexts.set(report.id, context);
  void runUploadOperation(createUploadOperationHost(ctx), report, normalized, context);
  return structuredClone(report);
}

export async function startDeleteOperation(
  ctx: OperationQueueHostContext,
  input: unknown,
): Promise<OperationReport> {
  const normalized = normalizeDeleteInput(input);
  const report = ctx.createReport("delete", "Delete queued.");
  ctx.operationContexts.set(report.id, { kind: "delete", input: normalized });
  void runDeleteOperation(createDeleteOperationHost(ctx), report, normalized);
  return structuredClone(report);
}

export async function startRenameOperation(
  ctx: OperationQueueHostContext,
  connectionId: unknown,
  plan: unknown,
): Promise<OperationReport> {
  const normalizedConnectionId = normalizeConnectionId(connectionId);
  const normalizedPlan = normalizeRenamePlan(plan);
  const report = ctx.createReport(
    normalizedPlan.operation === "copy" ? "copy" : "rename",
    normalizedPlan.operation === "copy" ? "Copy queued." : "Move queued.",
  );
  const context: OperationRetryContext = {
    kind: "rename",
    connectionId: normalizedConnectionId,
    plan: normalizedPlan,
    attemptedItems: [...normalizedPlan.items],
  };
  ctx.operationContexts.set(report.id, context);
  void runRenameOperation(
    createRenameOperationHost(ctx, context),
    report,
    normalizedConnectionId,
    normalizedPlan,
  );
  return structuredClone(report);
}

function normalizeConnectionId(value: unknown): ConnectionId {
  if (typeof value !== "string") {
    throw new Error("Connection id must be a string.");
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error("Connection id must not be empty.");
  }
  return trimmed as ConnectionId;
}
