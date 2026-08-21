import { describe, expect, it } from "vitest";
import type { ConnectionId, OperationId, TransferId, TransferItem } from "../../shared/types.js";
import {
  completeCanceledTransfer,
  completeSkippedTransfer,
} from "./operationQueueTransferState.js";
import {
  completeSucceededDownloadTransfer,
  failDownloadTransfer,
  recordDownloadTransferDestination,
  recordDownloadTransferHead,
  startDownloadTransfer,
} from "./operationQueueDownloadTransferState.js";

const timestamp = "2026-07-02T10:00:00.000Z";

describe("operation queue download transfer state", () => {
  it("starts transfers and records provider head and destination details", () => {
    const transfer = makeTransfer();

    startDownloadTransfer(transfer, timestamp);
    recordDownloadTransferHead(transfer, 42);
    recordDownloadTransferDestination(transfer, "/tmp/file.txt");

    expect(transfer).toEqual(
      expect.objectContaining({
        status: "running",
        startedAt: timestamp,
        attempts: 1,
        message: "Downloading.",
        bytesTotal: 42,
        destination: "/tmp/file.txt",
      }),
    );
  });

  it("marks skipped, canceled, and succeeded terminal states", () => {
    const skipped = makeTransfer();
    const canceled = makeTransfer();
    const succeeded = makeTransfer();

    completeSkippedTransfer(skipped, "Skipped existing local file.", timestamp);
    completeCanceledTransfer(canceled, "Canceled by destination picker.", timestamp);
    completeSucceededDownloadTransfer(succeeded, timestamp);

    expect(skipped).toEqual(
      expect.objectContaining({
        status: "skipped",
        message: "Skipped existing local file.",
        completedAt: timestamp,
      }),
    );
    expect(canceled).toEqual(
      expect.objectContaining({
        status: "canceled",
        message: "Canceled by destination picker.",
        completedAt: timestamp,
      }),
    );
    expect(succeeded).toEqual(
      expect.objectContaining({
        status: "succeeded",
        message: "Download complete.",
        completedAt: timestamp,
      }),
    );
  });

  it("normalizes provider errors into failed transfer state", () => {
    const transfer = makeTransfer();

    failDownloadTransfer(transfer, new Error("provider denied"), timestamp);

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
    id: "transfer_download" as TransferId,
    operationId: "op_download" as OperationId,
    kind: "download",
    status: "queued",
    connectionId: "conn" as ConnectionId,
    bucket: "bucket",
    key: "file.txt",
    bytesDone: 0,
    attempts: 0,
    message: "Queued.",
  };
}
