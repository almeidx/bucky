import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, OperationId, OperationReport, TransferId } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import {
  createOperationQueueRuntimeHostContext,
  type OperationQueueRuntimeLimiter,
  type OperationQueueRetryStarters,
} from "./operationQueueRuntimeHostContext.js";
import { OperationQueueRuntimeRecords } from "./operationQueueRuntimeRecords.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

const connectionId = "connection-1" as ConnectionId;

describe("operation queue runtime host context", () => {
  it("exposes runtime-owned records, maps, limiter, and retry starters", async () => {
    const harness = createHarness();

    expect(harness.ctx.transfers).toBe(harness.transfers);
    expect(harness.ctx.reports).toBe(harness.reports);
    expect(harness.ctx.downloadContexts).toBe(harness.downloadContexts);
    expect(harness.ctx.uploadContexts).toBe(harness.uploadContexts);
    expect(harness.ctx.operationContexts).toBe(harness.operationContexts);

    const report = harness.ctx.createReport("download", "Queued download.");
    const transfer = harness.ctx.createTransfer(
      report.id,
      "download",
      connectionId,
      "example-backups",
      "logs/app.log",
    );
    const controller = new AbortController();

    harness.ctx.setAbortController(transfer.id, controller);
    await expect(harness.ctx.runLimited(connectionId, async () => "limited")).resolves.toBe(
      "limited",
    );
    harness.ctx.markReportRunning(report);
    harness.ctx.updateReportSummary(report, "Running download.");
    harness.ctx.emit();
    harness.ctx.deleteAbortController(transfer.id);
    await harness.ctx.startDelete({ kind: "delete" });

    expect(harness.reports).toContain(report);
    expect(harness.transfers).toContain(transfer);
    expect(harness.abortControllers.has(transfer.id)).toBe(false);
    expect(harness.runLimitedCalls).toEqual([connectionId]);
    expect(report.summary).toBe("Running download.");
    expect(harness.emit).toHaveBeenCalled();
    expect(harness.retryStarters.startDelete).toHaveBeenCalledWith({ kind: "delete" });
  });
});

function createHarness() {
  const transfers: ReturnType<typeof createOperationQueueRuntimeHostContext>["transfers"] = [];
  const reports: OperationReport[] = [];
  const operationControllers = new Map<OperationId, AbortController>();
  const abortControllers = new Map<TransferId, AbortController>();
  const downloadContexts = new Map();
  const uploadContexts = new Map();
  const operationContexts = new Map();
  const emit = vi.fn<() => void>();
  const runLimitedCalls: ConnectionId[] = [];
  const retryStarters: OperationQueueRetryStarters = {
    startDelete: vi.fn<OperationQueueRetryStarters["startDelete"]>(async () =>
      operationReport("delete"),
    ),
    startRename: vi.fn<OperationQueueRetryStarters["startRename"]>(async () =>
      operationReport("rename"),
    ),
    startTagEdit: vi.fn<OperationQueueRetryStarters["startTagEdit"]>(async () =>
      operationReport("tag-edit"),
    ),
    startMetadataRewrite: vi.fn<OperationQueueRetryStarters["startMetadataRewrite"]>(async () =>
      operationReport("metadata-rewrite"),
    ),
  };
  const records = new OperationQueueRuntimeRecords({
    transfers,
    reports,
    operationControllers,
    operationContexts,
    logger: { warn: vi.fn<Logger["warn"]>() } as unknown as Logger,
    emit,
  });
  const limiter: OperationQueueRuntimeLimiter = {
    run: async (callConnectionId, fn) => {
      runLimitedCalls.push(callConnectionId);
      return fn();
    },
  };
  const ctx = createOperationQueueRuntimeHostContext({
    adapter: {} as S3Adapter,
    abortControllers,
    downloadContexts,
    emit,
    limiter,
    operationContexts,
    records,
    reports,
    retryStarters,
    transfers,
    uploadContexts,
  });

  return {
    abortControllers,
    ctx,
    downloadContexts,
    emit,
    operationContexts,
    reports,
    retryStarters,
    runLimitedCalls,
    transfers,
    uploadContexts,
  };
}

function operationReport(kind: OperationReport["kind"]): OperationReport {
  return {
    id: `op_${kind}` as OperationId,
    kind,
    status: "queued",
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    summary: "Queued.",
    itemCount: 0,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}
