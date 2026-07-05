import type { BucketStatus, ConnectionId } from "./typesCore.js";

export interface BucketSummary {
  name: string;
  status: BucketStatus;
  creationDate?: string;
  error?: NormalizedError;
  region?: string;
  manuallyPinned: boolean;
}

export interface ValidationResult {
  ok: boolean;
  checkedAt: string;
  message: string;
  buckets?: BucketSummary[];
  diagnostics?: DiagnosticEntry[];
  error?: NormalizedError;
}

export interface DiagnosticEntry {
  id: string;
  at: string;
  connectionId?: ConnectionId;
  bucket?: string;
  operation: string;
  endpoint?: string;
  region?: string;
  httpStatus?: number;
  providerRequestId?: string;
  retryCount?: number;
  durationMs?: number;
  message: string;
  raw?: string;
}

export type ErrorCategory =
  | "access-denied"
  | "not-found"
  | "signature"
  | "credentials-unavailable"
  | "session-expired"
  | "region-mismatch"
  | "throttling"
  | "clock-skew"
  | "network"
  | "tls"
  | "invalid-object-state"
  | "precondition-failed"
  | "partial-batch"
  | "unknown";

export interface NormalizedError {
  category: ErrorCategory;
  title: string;
  message: string;
  hint: string;
  redactedDetail?: string;
  httpStatus?: number;
  providerRequestId?: string;
  retryCount?: number;
  correctRegion?: string;
}
