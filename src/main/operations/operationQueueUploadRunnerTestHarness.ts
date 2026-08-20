/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { OperationId, TransferId, TransferItem } from "../../shared/types.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import type { UploadTransferHost } from "./operationQueueUploadRunner.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { connectionId, drainReadable } from "./operationQueueTestUtils.js";
export { connectionId, drainReadable } from "./operationQueueTestUtils.js";

export function makeRequest(conflictPolicy: "overwrite" | "skip" | "cancel") {
  return {
    connectionId,
    bucket: "bucket",
    prefix: "uploads/",
    paths: [],
    conflictPolicy,
  };
}

export function makeItem(path: string, key: string, size: number): UploadPlanItem {
  return { path, key, size };
}

export function makeTransfer(key: string): TransferItem {
  return {
    id: "transfer_upload" as TransferId,
    operationId: "op_upload" as OperationId,
    kind: "upload",
    status: "queued",
    connectionId,
    bucket: "bucket",
    key,
    bytesDone: 0,
    attempts: 0,
    message: "Queued.",
  };
}

export function makeHost(overrides: Partial<UploadTransferHost> = {}): UploadTransferHost {
  return {
    adapter: makeAdapter(),
    setAbortController: vi.fn<UploadTransferHost["setAbortController"]>(),
    deleteAbortController: vi.fn<UploadTransferHost["deleteAbortController"]>(),
    emit: vi.fn<UploadTransferHost["emit"]>(),
    ...overrides,
  };
}

export function makeAdapter(
  overrides: Partial<UploadTransferHost["adapter"]> = {},
): UploadTransferHost["adapter"] {
  return {
    headObject: vi.fn<S3Adapter["headObject"]>(async () => {
      throw Object.assign(new Error("not found"), { $metadata: { httpStatusCode: 404 } });
    }) as S3Adapter["headObject"],
    putObject: vi.fn<S3Adapter["putObject"]>(async (input) => {
      await drainReadable(input.body);
    }) as S3Adapter["putObject"],
    ...overrides,
  };
}
