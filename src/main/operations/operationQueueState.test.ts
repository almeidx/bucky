import { describe, expect, it } from "vitest";
import type {
  ConnectionId,
  OperationId,
  OperationStatus,
  TransferItem,
  TransferStatus,
} from "../../shared/types.js";
import {
  addOperationReportDetail,
  createQueuedOperationReport,
  failOperationReport,
  finishOperationReport,
  isTerminalOperationStatus,
  markOperationReportRunning,
  updateOperationReportSummary,
} from "./operationQueueReportState.js";
import {
  createQueuedTransfer,
  markTransferCanceled,
  operationDetailStatusForTransfer,
  queuedCancelMessage,
  transferByteProgress,
} from "./operationQueueTransferState.js";
import { makeTransfer } from "./operationQueueRuntimeTestHarness.js";

function transferItem(
  status: TransferStatus,
  operationId = "op_1" as OperationId,
  overrides: Partial<TransferItem> = {},
): TransferItem {
  return makeTransfer(status, operationId, "file.txt", overrides);
}

describe("operationQueueState", () => {
  it("creates queued reports and transfers with stable defaults", () => {
    const report = createQueuedOperationReport("download", "Download queued.");
    const transfer = createQueuedTransfer(
      report.id,
      "download",
      "conn" as ConnectionId,
      "bucket",
      "file.txt",
    );

    expect(report).toEqual(
      expect.objectContaining({
        kind: "download",
        status: "queued",
        summary: "Download queued.",
        itemCount: 0,
        succeeded: 0,
        failed: 0,
        canceled: 0,
        details: [],
      }),
    );
    expect(transfer).toEqual(
      expect.objectContaining({
        operationId: report.id,
        kind: "download",
        status: "queued",
        connectionId: "conn",
        bucket: "bucket",
        key: "file.txt",
        bytesDone: 0,
        attempts: 0,
        message: "Queued.",
      }),
    );
  });

  it("updates running reports while preserving terminal summaries", () => {
    const report = createQueuedOperationReport("upload", "Upload queued.");

    expect(markOperationReportRunning(report)).toBe(true);
    expect(report.status).toBe("running");
    expect(updateOperationReportSummary(report, "Upload running.")).toBe(true);
    expect(report.summary).toBe("Upload running.");

    finishOperationReport(report, false);
    const terminalSummary = report.summary;
    expect(updateOperationReportSummary(report, "late progress")).toBe(false);
    expect(report.summary).toBe(terminalSummary);
  });

  it("counts report details and marks retryable failed reports only when context exists", () => {
    const report = createQueuedOperationReport("delete", "Delete queued.");

    addOperationReportDetail(
      report,
      { key: "ok.txt", status: "succeeded", message: "Done." },
      true,
    );
    addOperationReportDetail(
      report,
      { key: "bad.txt", status: "failed", message: "Failed." },
      true,
    );
    finishOperationReport(report, true);

    expect(report).toEqual(
      expect.objectContaining({
        status: "failed",
        itemCount: 2,
        succeeded: 1,
        failed: 1,
        canceled: 0,
        retryable: true,
      }),
    );

    const noRetryReport = createQueuedOperationReport("delete", "Delete queued.");
    addOperationReportDetail(
      noRetryReport,
      { key: "bad.txt", status: "failed", message: "Failed." },
      false,
    );
    finishOperationReport(noRetryReport, false);
    expect(noRetryReport).not.toHaveProperty("retryable");
  });

  it("normalizes failed reports and preserves retryability from failed details", () => {
    const report = createQueuedOperationReport("metadata-rewrite", "Metadata rewrite queued.");
    addOperationReportDetail(
      report,
      { key: "bad.txt", status: "failed", message: "Failed." },
      true,
    );

    const normalized = failOperationReport(report, new Error("provider denied"), true, {
      countFailure: false,
    });

    expect(normalized.message).toBe("provider denied");
    expect(report).toEqual(
      expect.objectContaining({
        status: "failed",
        failed: 1,
        summary: "provider denied",
        retryable: true,
      }),
    );
  });
});

describe("operationQueueState helpers", () => {
  it("marks non-terminal transfers canceled without rewriting terminal transfers", () => {
    const transfer = transferItem("running");
    expect(markTransferCanceled(transfer, "Canceled before download started.")).toBe(true);
    expect(transfer).toEqual(
      expect.objectContaining({
        status: "canceled",
        message: "Canceled before download started.",
        completedAt: expect.any(String),
      }),
    );

    const terminal = transferItem("succeeded", "op_1" as OperationId, {
      message: "Download complete.",
    });
    expect(markTransferCanceled(terminal, "late cancel")).toBe(false);
    expect(terminal).toEqual(
      expect.objectContaining({ status: "succeeded", message: "Download complete." }),
    );
  });

  it("derives progress totals and transfer detail statuses", () => {
    const operationId = "op_1" as OperationId;
    const transfers = [
      transferItem("running", operationId, { bytesDone: 3, bytesTotal: 5 }),
      transferItem("running", operationId, { bytesDone: 2, bytesTotal: 7 }),
      transferItem("running", "op_other" as OperationId, { bytesDone: 100, bytesTotal: 100 }),
    ];
    expect(transferByteProgress(transfers, operationId, "download")).toEqual({
      done: 5,
      total: 12,
    });

    const unknownTotalTransfers: TransferItem[] = [
      transferItem("running", operationId, { bytesDone: 3, bytesTotal: 5 }),
      transferItem("running", operationId, { bytesDone: 2 }),
    ];
    expect(transferByteProgress(unknownTotalTransfers, operationId, "download")).toEqual({
      done: 5,
      total: undefined,
    });

    expect(operationDetailStatusForTransfer(transferItem("succeeded"))).toBe("succeeded");
    expect(operationDetailStatusForTransfer(transferItem("skipped"))).toBe("skipped");
    expect(operationDetailStatusForTransfer(transferItem("canceled"))).toBe("canceled");
    expect(operationDetailStatusForTransfer(transferItem("failed"))).toBe("failed");
    expect(operationDetailStatusForTransfer(transferItem("running"))).toBe("failed");
  });

  it.each([
    { status: "succeeded" as OperationStatus, terminal: true },
    { status: "failed" as OperationStatus, terminal: true },
    { status: "canceled" as OperationStatus, terminal: true },
    { status: "skipped" as OperationStatus, terminal: true },
    { status: "running" as OperationStatus, terminal: false },
  ])("reports $status as terminal: $terminal", ({ status, terminal }) => {
    expect(isTerminalOperationStatus(status)).toBe(terminal);
  });

  it.each([
    { kind: "download" as const, message: "Canceled before download started." },
    { kind: "upload" as const, message: "Canceled before upload started." },
  ])("builds the queued cancel message for $kind", ({ kind, message }) => {
    expect(queuedCancelMessage(kind)).toBe(message);
  });
});
