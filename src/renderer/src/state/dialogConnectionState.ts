import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ConnectionMetadata,
  ImportCandidate,
  ValidationResult,
} from "../../../shared/types.js";
import type { ConnectionDialogSource, ConnectionSelectionSource } from "./dialogSources.js";

export type ConnectionDialogState = {
  kind: "connection";
  connection?: ConnectionMetadata;
  testing?: boolean;
  validation?: ValidationResult;
  importCandidates?: ImportCandidate[];
  importError?: string;
  importHttpWarningCandidate?: ImportCandidate;
  importPlaintextCandidate?: ImportCandidate;
  importLoading?: boolean;
  importingCandidateId?: string;
  plaintextConsentRequired?: boolean;
};

export type RemoveConnectionDialogState = {
  kind: "confirm-remove-connection";
  connection: ConnectionMetadata;
  source?: ConnectionSelectionSource;
};

export type DeleteBucketDialogState = {
  kind: "confirm-delete-bucket";
  bucket: BucketSummary;
  source: ConnectionDialogSource;
  typed: string;
};

export type ManualBucketDialogState = {
  kind: "manual-bucket";
  bucket: string;
  source: ConnectionDialogSource;
};

export type RegionMismatchDialogState = {
  kind: "region-mismatch";
  connectionId: ConnectionId;
  bucket: string;
  currentRegion?: string;
  correctRegion: string;
  retryTab?: BrowseTabState;
  retryPath?: string;
};

export type ConnectionScopedDialogState =
  | ConnectionDialogState
  | RemoveConnectionDialogState
  | DeleteBucketDialogState
  | ManualBucketDialogState
  | RegionMismatchDialogState;
