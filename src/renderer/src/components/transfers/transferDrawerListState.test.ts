import { describe, expect, it } from "vitest";
import type {
  ConnectionId,
  OperationId,
  OperationReport,
  OperationStatus,
  TransferId,
  TransferItem,
  TransferStatus,
} from "../../../../shared/types.js";
import {
  defaultTransferActivityTab,
  partitionTransferActivity,
  transferActivityEntryCount,
  transferActivitySummary,
  transferActivityTabSummary,
  transferActivityTabHasEntries,
} from "./transferDrawerListState.js";

const connectionId = "connection-1" as ConnectionId;

describe("transferDrawerListState", () => {
  it("keeps queued, running, canceling, and failed activity visible together", () => {
    const statuses: TransferStatus[] = [
      "queued",
      "running",
      "canceling",
      "succeeded",
      "failed",
      "canceled",
      "skipped",
    ];
    const transfers = statuses.map((status, index) => transfer(index, status));
    const reports = statuses.map((status, index) => report(index, status));

    const sections = partitionTransferActivity(transfers, reports);

    expect(sections.active.transfers.map(({ status }) => status)).toEqual([
      "queued",
      "running",
      "canceling",
      "failed",
    ]);
    expect(sections.active.reports.map(({ status }) => status)).toEqual([
      "queued",
      "running",
      "canceling",
      "failed",
    ]);
    expect(sections.history.transfers.map(({ status }) => status)).toEqual([
      "succeeded",
      "canceled",
      "skipped",
    ]);
    expect(sections.history.reports.map(({ status }) => status)).toEqual([
      "succeeded",
      "canceled",
      "skipped",
    ]);
  });

  it("defaults to active work and falls back to history when work is complete", () => {
    const active = partitionTransferActivity([transfer(1, "running")], [report(1, "succeeded")]);
    const history = partitionTransferActivity([transfer(1, "succeeded")], [report(1, "canceled")]);

    expect(defaultTransferActivityTab(active)).toBe("active");
    expect(transferActivityTabHasEntries(active, "active")).toBe(true);
    expect(transferActivityTabHasEntries(active, "history")).toBe(true);
    expect(defaultTransferActivityTab(history)).toBe("history");
    expect(transferActivityTabHasEntries(history, "active")).toBe(false);
    expect(transferActivityEntryCount(history.history)).toBe(2);
  });

  it("summarizes progress, attention, history, and empty activity", () => {
    expect(
      transferActivitySummary(
        partitionTransferActivity(
          [transfer(1, "running"), transfer(2, "failed")],
          [report(1, "failed")],
        ),
      ),
    ).toBe("1 in progress · 2 need attention");
    expect(transferActivitySummary(partitionTransferActivity([], [report(1, "failed")]))).toBe(
      "1 needs attention",
    );
    expect(transferActivitySummary(partitionTransferActivity([], [report(1, "succeeded")]))).toBe(
      "1 recent entry",
    );
    expect(transferActivitySummary(partitionTransferActivity([], []))).toBe("No transfer activity");
  });

  it("summarizes the selected activity tab", () => {
    const sections = partitionTransferActivity(
      [transfer(1, "running"), transfer(2, "succeeded")],
      [],
    );
    expect(transferActivityTabSummary(sections, "active")).toBe("1 in progress");
    expect(transferActivityTabSummary(sections, "history")).toBe("1 recent entry");

    const reports = partitionTransferActivity([], [report(1, "succeeded")]);
    expect(transferActivityTabSummary(reports, "history")).toBe("Download update.");
  });
});

function transfer(index: number, status: TransferStatus): TransferItem {
  return {
    id: `transfer-${index}` as TransferId,
    operationId: "operation-1" as OperationId,
    kind: "download",
    status,
    connectionId,
    bucket: "example-backups",
    key: `object-${index}.txt`,
    bytesDone: 0,
    attempts: 0,
    message: "Transfer update.",
  };
}

function report(index: number, status: OperationStatus): OperationReport {
  return {
    id: `operation-${index}` as OperationId,
    kind: "download",
    status,
    createdAt: "2026-06-21T00:00:00.000Z",
    updatedAt: "2026-06-21T00:00:01.000Z",
    summary: "Download update.",
    itemCount: 0,
    succeeded: 0,
    failed: status === "failed" ? 1 : 0,
    canceled: status === "canceled" ? 1 : 0,
    details: [],
  };
}
