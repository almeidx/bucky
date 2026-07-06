import { describe, expect, it } from "vitest";
import type {
  ConnectionId,
  NormalizedError,
  OperationId,
  TransferId,
  TransferItem,
} from "../../shared/types.js";
import { prepareTransferForRetry } from "./operationQueueTransferRetryState.js";

describe("operation queue transfer retry state", () => {
  it("resets failed transfer state for a queued retry report", () => {
    const transfer = failedTransfer();
    const retryOperationId = "op_retry" as OperationId;

    prepareTransferForRetry(transfer, retryOperationId);

    expect(transfer).toEqual(
      expect.objectContaining({
        operationId: retryOperationId,
        status: "queued",
        message: "Retry queued.",
        error: undefined,
        startedAt: undefined,
        completedAt: undefined,
        bytesDone: 0,
        bytesTotal: undefined,
      }),
    );
  });
});

function failedTransfer(): TransferItem {
  return {
    id: "transfer_retry" as TransferId,
    operationId: "op_original" as OperationId,
    kind: "upload",
    status: "failed",
    connectionId: "conn" as ConnectionId,
    bucket: "bucket",
    key: "uploads/file.txt",
    bytesDone: 3,
    bytesTotal: 5,
    attempts: 1,
    message: "provider denied",
    error: {
      category: "unknown",
      title: "Upload failed",
      message: "provider denied",
    } as NormalizedError,
    startedAt: "2026-07-02T10:00:00.000Z",
    completedAt: "2026-07-02T10:00:01.000Z",
  };
}
