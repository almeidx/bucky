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

export interface ConnectionDialogDraft {
  displayName: string;
  provider: ConnectionMetadata["provider"];
  endpoint: string;
  region: string;
  addressing: ConnectionMetadata["addressing"];
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
  sessionExpiresAt: string;
  customCaBundlePath: string;
  skipTlsVerify: boolean;
  acceptedHttpWarning: boolean;
  acceptedTlsWarning: boolean;
  acceptPlaintextStorage: boolean;
  pinnedBuckets: string;
}

export type ConnectionDialogState = DialogFeedbackState & {
  announceValidation?: boolean;
  draft?: ConnectionDialogDraft;
  focusRemoveOnOpen?: boolean;
  kind: "connection";
  connection?: ConnectionMetadata;
  testing?: boolean;
  validation?: ValidationResult;
  validationRefreshError?: string;
  importCandidates?: ImportCandidate[];
  importError?: string;
  importHttpWarningCandidate?: ImportCandidate;
  importPlaintextCandidate?: ImportCandidate;
  importLoading?: boolean;
  importingCandidateId?: string;
  plaintextConsentRequired?: boolean;
};

export type RemoveConnectionDialogState = DialogFeedbackState & {
  confirmationId?: string;
  kind: "confirm-remove-connection";
  connection: ConnectionMetadata;
  returnDialog?: ConnectionDialogState;
  source?: ConnectionSelectionSource;
};

export type DeleteBucketDialogState = DialogFeedbackState & {
  kind: "confirm-delete-bucket";
  bucket: BucketSummary;
  source: ConnectionDialogSource;
  typed: string;
};

export type ManualBucketDialogState = DialogFeedbackState & {
  kind: "manual-bucket";
  bucket: string;
  source: ConnectionDialogSource;
};

export type RegionMismatchDialogState = DialogFeedbackState & {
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
