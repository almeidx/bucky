import type {
  ConnectionId,
  OperationId,
  OperationReport,
  TransferId,
  TransferItem,
} from "../../../../shared/types.js";

const connectionId = "connection-1" as ConnectionId;

export function transfer(patch: Partial<TransferItem> = {}): TransferItem {
  return {
    attempts: 0,
    bucket: "example-backups",
    bytesDone: 3481,
    bytesTotal: 3481,
    connectionId,
    id: "transfer-1" as TransferId,
    key: "manifest.json",
    kind: "download",
    message: "Queued.",
    operationId: "operation-1" as OperationId,
    status: "queued",
    ...patch,
  };
}

export function report(patch: Partial<OperationReport> = {}): OperationReport {
  return {
    canceled: 0,
    createdAt: "2026-06-21T00:00:00.000Z",
    details: [
      {
        error: {
          category: "access-denied",
          hint: "Check that the credentials allow s3:DeleteObject.",
          message: "The provider denied delete.",
          title: "Permission denied",
        },
        key: "old/source.txt",
        message: "Copied destination, but original delete failed.",
        status: "failed",
        targetKey: "new/source.txt",
      },
    ],
    failed: 1,
    id: "operation-1" as OperationId,
    itemCount: 1,
    kind: "rename",
    retryable: true,
    status: "failed",
    succeeded: 0,
    summary: "rename finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
    updatedAt: "2026-06-21T00:00:01.000Z",
    ...patch,
  };
}
