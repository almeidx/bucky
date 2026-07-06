import { describe, expect, it } from "vitest";
import type { ConnectionId, OperationId, TransferId, TransferItem } from "../../shared/types.js";
import {
  isTerminalOperationStatus,
  markTransferCanceled,
  operationDetailStatusForTransfer,
  queuedCancelMessage,
  transferByteProgress,
} from "./operationQueueState.js";

describe("operationQueueState helpers", () => {
  it("marks non-terminal transfers canceled without rewriting terminal transfers", () => {
    const transfer = makeTransfer("running");
    expect(markTransferCanceled(transfer, "Canceled before download started.")).toBe(true);
    expect(transfer).toEqual(
      expect.objectContaining({
        status: "canceled",
        message: "Canceled before download started.",
        completedAt: expect.any(String),
      }),
    );

    const terminal = makeTransfer("succeeded");
    terminal.message = "Download complete.";
    expect(markTransferCanceled(terminal, "late cancel")).toBe(false);
    expect(terminal).toEqual(
      expect.objectContaining({ status: "succeeded", message: "Download complete." }),
    );
  });

  it("derives progress totals and transfer detail statuses", () => {
    const operationId = "op_1" as OperationId;
    const transfers = [
      { ...makeTransfer("running", operationId), bytesDone: 3, bytesTotal: 5 },
      { ...makeTransfer("running", operationId), bytesDone: 2, bytesTotal: 7 },
      { ...makeTransfer("running", "op_other" as OperationId), bytesDone: 100, bytesTotal: 100 },
    ];
    expect(transferByteProgress(transfers, operationId, "download")).toEqual({
      done: 5,
      total: 12,
    });

    const unknownTotalTransfers: TransferItem[] = [
      { ...makeTransfer("running", operationId), bytesDone: 3, bytesTotal: 5 },
      { ...makeTransfer("running", operationId), bytesDone: 2 },
    ];
    expect(transferByteProgress(unknownTotalTransfers, operationId, "download")).toEqual({
      done: 5,
      total: undefined,
    });

    expect(operationDetailStatusForTransfer(makeTransfer("succeeded"))).toBe("succeeded");
    expect(operationDetailStatusForTransfer(makeTransfer("skipped"))).toBe("skipped");
    expect(operationDetailStatusForTransfer(makeTransfer("canceled"))).toBe("canceled");
    expect(operationDetailStatusForTransfer(makeTransfer("failed"))).toBe("failed");
    expect(operationDetailStatusForTransfer(makeTransfer("running"))).toBe("failed");
  });

  it("exposes terminal status and queued cancel message helpers", () => {
    expect(isTerminalOperationStatus("succeeded")).toBe(true);
    expect(isTerminalOperationStatus("failed")).toBe(true);
    expect(isTerminalOperationStatus("canceled")).toBe(true);
    expect(isTerminalOperationStatus("skipped")).toBe(true);
    expect(isTerminalOperationStatus("running")).toBe(false);
    expect(queuedCancelMessage("download")).toBe("Canceled before download started.");
    expect(queuedCancelMessage("upload")).toBe("Canceled before upload started.");
  });
});

function makeTransfer(
  status: TransferItem["status"],
  operationId = "op_1" as OperationId,
): TransferItem {
  return {
    id: "transfer_1" as TransferId,
    operationId,
    kind: "download",
    status,
    connectionId: "conn" as ConnectionId,
    bucket: "bucket",
    key: "file.txt",
    bytesDone: 0,
    attempts: 0,
    message: "Queued.",
  };
}
