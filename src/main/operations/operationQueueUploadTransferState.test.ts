import { describe, expect, it } from "vitest";
import type { ConnectionId, OperationId, TransferId, TransferItem } from "../../shared/types.js";
import {
  addUploadTransferProgress,
  completeCanceledUploadTransfer,
  completeSkippedUploadTransfer,
  completeSucceededUploadTransfer,
  failUploadTransfer,
  startUploadTransfer,
} from "./operationQueueUploadTransferState.js";

const timestamp = "2026-07-02T11:00:00.000Z";

describe("operation queue upload transfer state", () => {
  it("starts transfers and accumulates upload byte progress", () => {
    const transfer = makeTransfer();

    startUploadTransfer(transfer, 10, timestamp);
    addUploadTransferProgress(transfer, 4);
    addUploadTransferProgress(transfer, 6);

    expect(transfer).toEqual(
      expect.objectContaining({
        status: "running",
        startedAt: timestamp,
        attempts: 1,
        bytesDone: 10,
        bytesTotal: 10,
        message: "Uploading.",
      }),
    );
  });

  it("marks skipped, canceled, and succeeded terminal states", () => {
    const skipped = makeTransfer();
    const canceled = makeTransfer();
    const succeeded = makeTransfer();

    completeSkippedUploadTransfer(skipped, "Skipped existing remote object.", timestamp);
    completeCanceledUploadTransfer(canceled, "Canceled by conflict policy.", timestamp);
    completeSucceededUploadTransfer(succeeded, 12, timestamp);

    expect(skipped).toEqual(
      expect.objectContaining({
        status: "skipped",
        message: "Skipped existing remote object.",
        completedAt: timestamp,
      }),
    );
    expect(canceled).toEqual(
      expect.objectContaining({
        status: "canceled",
        message: "Canceled by conflict policy.",
        completedAt: timestamp,
      }),
    );
    expect(succeeded).toEqual(
      expect.objectContaining({
        status: "succeeded",
        bytesDone: 12,
        message: "Upload complete.",
        completedAt: timestamp,
      }),
    );
  });

  it("normalizes provider errors into failed transfer state", () => {
    const transfer = makeTransfer();

    failUploadTransfer(transfer, new Error("provider denied"), timestamp);

    expect(transfer).toEqual(
      expect.objectContaining({
        status: "failed",
        message: "provider denied",
        completedAt: timestamp,
      }),
    );
    expect(transfer.error).toEqual(expect.objectContaining({ message: "provider denied" }));
  });
});

function makeTransfer(): TransferItem {
  return {
    id: "transfer_upload" as TransferId,
    operationId: "op_upload" as OperationId,
    kind: "upload",
    status: "queued",
    connectionId: "conn" as ConnectionId,
    bucket: "bucket",
    key: "file.txt",
    bytesDone: 0,
    attempts: 0,
    message: "Queued.",
  };
}
