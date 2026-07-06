import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import {
  addOperationReportDetail,
  createQueuedOperationReport,
  createQueuedTransfer,
  failOperationReport,
  finishOperationReport,
  markOperationReportRunning,
  updateOperationReportSummary,
} from "./operationQueueState.js";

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
