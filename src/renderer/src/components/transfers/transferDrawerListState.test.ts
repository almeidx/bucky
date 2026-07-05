import { describe, expect, it } from "vitest";
import type {
  ConnectionId,
  OperationId,
  OperationReport,
  TransferId,
  TransferItem,
} from "../../../../shared/types.js";
import {
  VISIBLE_OPERATION_DETAIL_LIMIT,
  VISIBLE_OPERATION_REPORT_LIMIT,
  VISIBLE_TRANSFER_LIMIT,
  visibleOperationDetails,
  visibleOperationReports,
  visibleTransfers,
} from "./transferDrawerListState.js";

const connectionId = "connection-1" as ConnectionId;

describe("transferDrawerListState", () => {
  it("limits visible transfers and reports hidden transfer counts", () => {
    const transfers = Array.from({ length: VISIBLE_TRANSFER_LIMIT + 2 }, (_, index) =>
      transfer(index),
    );

    expect(visibleTransfers(transfers)).toEqual({
      hiddenCount: 2,
      visibleItems: transfers.slice(0, VISIBLE_TRANSFER_LIMIT),
    });
    expect(visibleTransfers(transfers.slice(0, VISIBLE_TRANSFER_LIMIT))).toEqual({
      hiddenCount: 0,
      visibleItems: transfers.slice(0, VISIBLE_TRANSFER_LIMIT),
    });
  });

  it("limits visible operation reports and reports hidden report counts", () => {
    const reports = Array.from({ length: VISIBLE_OPERATION_REPORT_LIMIT + 1 }, (_, index) =>
      report(index),
    );

    expect(visibleOperationReports(reports)).toEqual({
      hiddenCount: 1,
      visibleItems: reports.slice(0, VISIBLE_OPERATION_REPORT_LIMIT),
    });
    expect(visibleOperationReports([])).toEqual({
      hiddenCount: 0,
      visibleItems: [],
    });
  });

  it("limits visible operation details and reports hidden detail counts", () => {
    const details = report(1).details;

    expect(visibleOperationDetails(details)).toEqual({
      hiddenCount: 1,
      visibleItems: details.slice(0, VISIBLE_OPERATION_DETAIL_LIMIT),
    });
  });
});

function transfer(index: number): TransferItem {
  return {
    id: `transfer-${index}` as TransferId,
    operationId: "operation-1" as OperationId,
    kind: "download",
    status: "queued",
    connectionId,
    bucket: "example-backups",
    key: `object-${index}.txt`,
    bytesDone: 0,
    attempts: 0,
    message: "Queued.",
  };
}

function report(index: number): OperationReport {
  return {
    id: `operation-${index}` as OperationId,
    kind: "download",
    status: "succeeded",
    createdAt: "2026-06-21T00:00:00.000Z",
    updatedAt: "2026-06-21T00:00:01.000Z",
    summary: "download finished.",
    itemCount: VISIBLE_OPERATION_DETAIL_LIMIT + 1,
    succeeded: VISIBLE_OPERATION_DETAIL_LIMIT + 1,
    failed: 0,
    canceled: 0,
    details: Array.from({ length: VISIBLE_OPERATION_DETAIL_LIMIT + 1 }, (_, detailIndex) => ({
      key: `object-${index}-${detailIndex}.txt`,
      status: "succeeded",
      message: "Downloaded.",
    })),
  };
}
