import type {
  BucketSummary,
  OperationId,
  OperationReport,
  TransferId,
  TransferItem,
} from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { connectionId, objectRow } from "./appControllerStateModelBaseTestFixtures.js";

export function objectPage(): ObjectPageState {
  return {
    rows: [objectRow],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}

export function bucketSummary(): BucketSummary {
  return {
    name: "example-backups",
    status: "verified",
    manuallyPinned: false,
  };
}

export function transferItem(): TransferItem {
  return {
    id: "transfer-1" as TransferId,
    operationId: "operation-1" as OperationId,
    kind: "download",
    status: "running",
    connectionId,
    bucket: "example-backups",
    key: objectRow.key,
    destination: "/tmp/report.txt",
    bytesDone: 512,
    bytesTotal: 1024,
    startedAt: "2026-06-22T00:00:00.000Z",
    attempts: 1,
    message: "Downloading.",
  };
}

export function operationReport(): OperationReport {
  return {
    id: "operation-1" as OperationId,
    kind: "delete",
    status: "succeeded",
    createdAt: "2026-06-22T00:00:00.000Z",
    updatedAt: "2026-06-22T00:00:01.000Z",
    summary: "Deleted 1 object.",
    itemCount: 1,
    succeeded: 1,
    failed: 0,
    canceled: 0,
    details: [],
  };
}
