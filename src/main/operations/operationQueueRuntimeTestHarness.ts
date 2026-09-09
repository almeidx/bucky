import { vi } from "vitest";
import type {
  ConnectionId,
  OperationId,
  OperationReport,
  OperationStatus,
  TransferId,
  TransferItem,
  TransferStatus,
} from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import type { OperationQueueRuntimeLifecycleState } from "./operationQueueRuntimeLifecycle.js";
import { OperationQueueRuntimeRecords } from "./operationQueueRuntimeRecords.js";

type OperationQueueRuntimeRecordsState = ConstructorParameters<
  typeof OperationQueueRuntimeRecords
>[0];

const connectionId = "conn" as ConnectionId;

export function makeLifecycleState(
  overrides: Partial<OperationQueueRuntimeLifecycleState> = {},
): OperationQueueRuntimeLifecycleState {
  return {
    transfers: [],
    reports: [],
    downloadContexts: new Map(),
    operationControllers: new Map(),
    abortControllers: new Map(),
    logger: makeLogger(),
    emit: vi.fn<() => void>(),
    ...overrides,
  };
}

export function makeRecordsState(
  overrides: Partial<OperationQueueRuntimeRecordsState> = {},
): OperationQueueRuntimeRecordsState {
  return {
    transfers: [],
    reports: [],
    operationControllers: new Map(),
    operationContexts: new Map(),
    logger: makeLogger(),
    emit: vi.fn<() => void>(),
    ...overrides,
  };
}

export function makeReport(
  status: OperationStatus,
  summary: string,
  overrides: Partial<OperationReport> = {},
): OperationReport {
  return {
    id: `op_${status}` as OperationId,
    kind: "download",
    status,
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    summary,
    itemCount: 0,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
    ...overrides,
  };
}

export function makeTransfer(
  status: TransferStatus,
  operationId: OperationId,
  key: string,
  overrides: Partial<TransferItem> = {},
): TransferItem {
  return {
    id: `transfer_${status}_${key}` as TransferId,
    operationId,
    kind: "download",
    status,
    connectionId,
    bucket: "bucket",
    key,
    bytesDone: 0,
    attempts: 1,
    message: "Queued.",
    ...overrides,
  };
}

export function snapshotReport(report: OperationReport): object {
  return {
    status: report.status,
    summary: report.summary,
    updatedAt: report.updatedAt,
    itemCount: report.itemCount,
    succeeded: report.succeeded,
    failed: report.failed,
    canceled: report.canceled,
  };
}

export function snapshotTransfer(transfer: TransferItem): object {
  return {
    id: transfer.id,
    status: transfer.status,
    message: transfer.message,
    completedAt: transfer.completedAt,
    destination: transfer.destination,
    bytesDone: transfer.bytesDone,
    attempts: transfer.attempts,
  };
}

function makeLogger(): Logger {
  return {
    warn: vi.fn<(message: string, detail?: unknown) => void>(),
  } as unknown as Logger;
}
