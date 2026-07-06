import { describe, expect, it, vi } from "vitest";
import type { OperationId, OperationReport } from "../../shared/types.js";
import {
  createUploadOperationProgressState,
  queueUpload,
  updateUploadOperationProgress,
  type UploadOperationProgressHost,
} from "./operationQueueUploadProgressState.js";

describe("operation queue upload progress state", () => {
  it("updates upload summaries from queued counts and byte progress", () => {
    const report = makeReport({ succeeded: 1 });
    const progress = createUploadOperationProgressState();
    const host = makeHost({ done: 3, total: 5 });

    queueUpload(progress);
    queueUpload(progress);
    updateUploadOperationProgress(host, report, progress);

    expect(host.updateReportSummary).toHaveBeenCalledWith(
      report,
      "Upload running: 2 queued, 1 complete, 3 B / 5 B uploaded.",
    );
  });

  it("formats unknown byte totals", () => {
    const report = makeReport();
    const progress = createUploadOperationProgressState();
    const host = makeHost({ done: 4 });

    queueUpload(progress);
    updateUploadOperationProgress(host, report, progress);

    expect(host.updateReportSummary).toHaveBeenCalledWith(
      report,
      "Upload running: 1 queued, 0 complete, 4 B uploaded.",
    );
  });
});

function makeHost(bytes: { done: number; total?: number }): UploadOperationProgressHost {
  return {
    transferByteProgress: vi.fn<UploadOperationProgressHost["transferByteProgress"]>(() => bytes),
    updateReportSummary: vi.fn<UploadOperationProgressHost["updateReportSummary"]>(
      (report, summary) => {
        report.summary = summary;
      },
    ),
  };
}

function makeReport(overrides: Partial<OperationReport> = {}): OperationReport {
  return {
    id: "op_upload" as OperationId,
    kind: "upload",
    status: "running",
    createdAt: "2026-07-02T00:00:00.000Z",
    updatedAt: "2026-07-02T00:00:00.000Z",
    summary: "Upload running.",
    itemCount: 0,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
    ...overrides,
  };
}
