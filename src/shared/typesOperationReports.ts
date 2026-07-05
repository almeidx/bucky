import type {
  ConnectionId,
  OperationId,
  OperationKind,
  OperationStatus,
  TransferId,
  TransferStatus,
} from "./typesCore.js";
import type { NormalizedError } from "./typesDiagnostics.js";

export interface TransferItem {
  id: TransferId;
  operationId: OperationId;
  kind: OperationKind;
  status: TransferStatus;
  connectionId: ConnectionId;
  bucket: string;
  key: string;
  destination?: string;
  bytesTotal?: number;
  bytesDone: number;
  startedAt?: string;
  completedAt?: string;
  attempts: number;
  message: string;
  error?: NormalizedError;
}

export interface OperationReport {
  id: OperationId;
  kind: OperationKind;
  status: OperationStatus;
  createdAt: string;
  updatedAt: string;
  summary: string;
  itemCount: number;
  succeeded: number;
  failed: number;
  canceled: number;
  details: OperationDetail[];
  retryable?: boolean;
}

export interface OperationDetail {
  key: string;
  targetKey?: string;
  status: "succeeded" | "failed" | "skipped" | "canceled";
  message: string;
  error?: NormalizedError;
}

export interface DeleteObjectOutcome {
  key: string;
  status: "succeeded" | "failed";
  message: string;
  error?: NormalizedError;
}
