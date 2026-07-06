/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type {
  ConnectionId,
  DownloadRequest,
  OperationId,
  TransferId,
  TransferItem,
} from "../../shared/types.js";
import type {
  DownloadPartialRegistry,
  DownloadTransferContext,
  DownloadTransferHost,
} from "./operationQueueDownloadRunner.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export const connectionId = "conn" as ConnectionId;

export function makeContext(
  destinationRoot: string,
  overrides: Partial<DownloadRequest> = {},
): DownloadTransferContext {
  return {
    request: {
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      destination: destinationRoot,
      destinationKind: "directory",
      conflictPolicy: "overwrite",
      ...overrides,
    },
    destinationRoot,
    stripPrefix: "",
  };
}

export function makeTransfer(key: string): TransferItem {
  return {
    id: "transfer_download" as TransferId,
    operationId: "op_download" as OperationId,
    kind: "download",
    status: "queued",
    connectionId,
    bucket: "bucket",
    key,
    bytesDone: 0,
    attempts: 0,
    message: "Queued.",
  };
}

export function makeHost(input: {
  send: (command: unknown, options?: unknown) => Promise<unknown>;
  partialRegistry?: DownloadPartialRegistry;
}): DownloadTransferHost {
  const client = { send: input.send } as Awaited<ReturnType<S3Adapter["bundle"]>>["client"];
  return {
    adapter: {
      bundle: vi.fn(async () => ({ client }) as Awaited<ReturnType<S3Adapter["bundle"]>>),
    },
    partialRegistry: input.partialRegistry ?? makePartialRegistry(),
    setAbortController: vi.fn<DownloadTransferHost["setAbortController"]>(),
    deleteAbortController: vi.fn<DownloadTransferHost["deleteAbortController"]>(),
    emit: vi.fn<DownloadTransferHost["emit"]>(),
  };
}

export function makePartialRegistry(): DownloadPartialRegistry {
  return {
    register: vi.fn(async () => undefined),
    unregister: vi.fn(async () => undefined),
  };
}
