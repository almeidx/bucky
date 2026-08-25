import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ConnectionMetadata,
  ImportCandidate,
  ValidationResult,
} from "../../../shared/types.js";
import type { ConnectionDialogSource, ConnectionSelectionSource } from "./dialogSources.js";
import type { DialogFeedbackState } from "./dialogFeedbackState.js";

export type ConnectionDialogState = DialogFeedbackState & {
  announceValidation?: boolean;
  kind: "connection";
  connection?: ConnectionMetadata;
  testing?: boolean;
  validation?: ValidationResult;
  validationRefreshError?: string;
  importCandidates?: ImportCandidate[];
  importError?: string;
  importHttpWarningCandidate?: ImportCandidate;
  importPlaintextCandidate?: ImportCandidate;
  importMode?: boolean;
  importReturnToManual?: boolean;
  importLoading?: boolean;
  importingCandidateId?: string;
  plaintextConsentRequired?: boolean;
};

export type RemoveConnectionDialogState = DialogFeedbackState & {
  kind: "confirm-remove-connection";
  connection: ConnectionMetadata;
  source?: ConnectionSelectionSource;
};

export type DeleteBucketDialogState = DialogFeedbackState & {
  kind: "confirm-delete-bucket";
  bucket: BucketSummary;
  source: ConnectionDialogSource;
  typed: string;
};

export type ManualBucketDialogOrigin = "command-palette" | "sidebar";

export type ManualBucketDialogState = DialogFeedbackState & {
  kind: "manual-bucket";
  bucket: string;
  origin: ManualBucketDialogOrigin;
  source: ConnectionDialogSource;
};

export type RegionMismatchDialogState = DialogFeedbackState & {
  kind: "region-mismatch";
  connectionId: ConnectionId;
  bucket: string;
  currentRegion?: string;
  correctRegion: string;
  feedbackTarget?: "field" | "page";
  retryTab?: BrowseTabState;
  retryPath?: string;
};

export type ConnectionScopedDialogState =
  | ConnectionDialogState
  | RemoveConnectionDialogState
  | DeleteBucketDialogState
  | ManualBucketDialogState
  | RegionMismatchDialogState;
