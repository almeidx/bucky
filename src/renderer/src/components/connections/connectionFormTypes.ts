import type {
  ConnectionMetadata,
  ImportCandidate,
  ValidationResult,
} from "../../../../shared/types.js";

export interface ConnectionFormValues {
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

export interface ConnectionFormProps {
  announceValidation?: boolean;
  connection?: ConnectionMetadata;
  error?: string;
  importAvailable: boolean;
  importAwsReadable: boolean;
  importCandidates?: ImportCandidate[];
  importError?: string;
  importHttpWarningCandidate?: ImportCandidate;
  importPlaintextCandidate?: ImportCandidate;
  importMode: boolean;
  importRcloneReadable: boolean;
  importReturnToManual: boolean;
  importLoading: boolean;
  importUnavailableMessage: string;
  importingCandidateId?: string;
  plaintextConsentRequired?: boolean;
  testing: boolean;
  validation?: ValidationResult;
  validationRefreshError?: string;
  onAcceptImportHttpWarning(candidate: ImportCandidate): Promise<void>;
  onAcceptImportPlaintextWarning(candidate: ImportCandidate): Promise<void>;
  onImportCandidate(candidate: ImportCandidate): Promise<void>;
  onExitImportMode(): void;
  onResetImportFeedback(): void;
  onLoadImports(): Promise<void>;
  onSubmit(values: ConnectionFormValues): Promise<void>;
  onTest(): Promise<void>;
  onRemove(connection: ConnectionMetadata): void;
}
