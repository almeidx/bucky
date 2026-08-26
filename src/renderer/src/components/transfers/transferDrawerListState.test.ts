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
} from "./transferDrawerListState.js";

const connectionId = "connection-1" as ConnectionId;

describe("transferDrawerListState", () => {
  it("keeps queued, running, canceling, and failed logical operations active", () => {
    const statuses: TransferStatus[] = [
      "queued",
      "running",
      "canceling",
      "succeeded",
      "failed",
      "canceled",
      "skipped",
    ];
    const transfers = statuses.map((status, index) =>
      transfer(index, status, `transfer-operation-${index}` as OperationId),
    );
    const reports = statuses.map((status, index) => report(index, status));

    const sections = partitionTransferActivity(transfers, reports);

    expect(sections.active.groups.map(({ status }) => status)).toEqual([
      "queued",
      "running",
      "canceling",
      "failed",
      "queued",
      "running",
      "canceling",
      "failed",
    ]);
    expect(sections.history.groups.map(({ status }) => status)).toEqual([
      "succeeded",
      "canceled",
      "skipped",
      "succeeded",
      "canceled",
      "skipped",
    ]);
  });

  it("lets a matching report classify and count the whole operation without losing children", () => {
    const operationId = "operation-1" as OperationId;
    const sections = partitionTransferActivity(
      [transfer(1, "running", operationId), transfer(2, "succeeded", operationId)],
      [report(1, "succeeded")],
    );

    expect(sections.active.groups).toEqual([]);
    expect(sections.history.groups).toHaveLength(1);
    expect(sections.history.groups[0]).toMatchObject({
      operationId,
      status: "succeeded",
    });
    expect(sections.history.groups[0]?.transfers.map(({ id }) => id)).toEqual([
      "transfer-1",
      "transfer-2",
    ]);
    expect(transferActivityEntryCount(sections.history)).toBe(1);
  });

  it("defaults once to active work and falls back to history when work is complete", () => {
    const active = partitionTransferActivity([transfer(1, "running")], []);
    const history = partitionTransferActivity([transfer(1, "succeeded")], []);

    expect(defaultTransferActivityTab(active)).toBe("active");
    expect(defaultTransferActivityTab(history)).toBe("history");
    expect(transferActivityEntryCount(history.history)).toBe(1);
  });

  it("summarizes progress, attention, history, and empty activity", () => {
    expect(
      transferActivitySummary(
        partitionTransferActivity(
          [
            transfer(1, "running", "operation-running" as OperationId),
            transfer(2, "failed", "operation-failed" as OperationId),
          ],
          [],
        ),
      ),
    ).toBe("1 in progress · 1 needs attention");
    expect(transferActivitySummary(partitionTransferActivity([], [report(1, "failed")]))).toBe(
      "1 needs attention",
    );
    expect(transferActivitySummary(partitionTransferActivity([], [report(1, "succeeded")]))).toBe(
      "1 recent activity",
    );
    expect(transferActivitySummary(partitionTransferActivity([], []))).toBe("0 recent activities");
  });
});

function transfer(
  index: number,
  status: TransferStatus,
  operationId = "orphan-operation-1" as OperationId,
): TransferItem {
  return {
    id: `transfer-${index}` as TransferId,
    operationId,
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
