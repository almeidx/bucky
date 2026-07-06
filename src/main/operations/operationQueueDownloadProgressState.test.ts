import { describe, expect, it, vi } from "vitest";
import type { OperationId, OperationReport } from "../../shared/types.js";
import {
  createDownloadOperationProgressState,
  queueDirectDownload,
  queuePrefixDownload,
  updateDownloadOperationProgress,
  updateDownloadPrefixListingProgress,
  type DownloadOperationProgressHost,
} from "./operationQueueDownloadProgressState.js";

describe("operation queue download progress state", () => {
  it("updates non-prefix download summaries from queued counts and byte progress", () => {
    const report = makeReport({ succeeded: 1 });
    const progress = createDownloadOperationProgressState({ prefixes: [] });
    const host = makeHost({ done: 3, total: 5 });

    queueDirectDownload(progress);
    queueDirectDownload(progress);
    updateDownloadOperationProgress(host, report, progress);

    expect(host.updateReportSummary).toHaveBeenCalledWith(
      report,
      "Download running: 2 queued, 1 complete, 3 B / 5 B downloaded.",
    );
  });

  it("tracks prefix discoveries and listing summaries", () => {
    const report = makeReport();
    const progress = createDownloadOperationProgressState({ prefixes: ["logs/"] });
    const host = makeHost({ done: 0 });

    updateDownloadPrefixListingProgress(host, report, "logs/", progress);
    queuePrefixDownload(progress);
    updateDownloadOperationProgress(host, report, progress);

    expect(host.updateReportSummary).toHaveBeenNthCalledWith(
      1,
      report,
      "Download running: listing logs/ (0 discovered from prefixes). Prefix totals are still being discovered.",
    );
    expect(host.updateReportSummary).toHaveBeenNthCalledWith(
      2,
      report,
      "Download running: 1 queued, 1 discovered from prefixes, 0 complete, 0 B downloaded. Prefix totals are still being discovered.",
    );
  });
});

function makeHost(bytes: { done: number; total?: number }): DownloadOperationProgressHost {
  return {
    transferByteProgress: vi.fn<DownloadOperationProgressHost["transferByteProgress"]>(() => bytes),
    updateReportSummary: vi.fn<DownloadOperationProgressHost["updateReportSummary"]>(
      (report, summary) => {
        report.summary = summary;
      },
    ),
  };
}

function makeReport(overrides: Partial<OperationReport> = {}): OperationReport {
  return {
    id: "op_download" as OperationId,
    kind: "download",
    status: "running",
    createdAt: "2026-07-02T00:00:00.000Z",
    updatedAt: "2026-07-02T00:00:00.000Z",
    summary: "Download running.",
    itemCount: 0,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
    ...overrides,
  };
}
