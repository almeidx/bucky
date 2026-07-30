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
  pinnedBuckets: string;
}

export interface ConnectionFormProps {
  connection?: ConnectionMetadata;
  importAvailable: boolean;
  importCandidates?: ImportCandidate[];
  importError?: string;
  importHttpWarningCandidate?: ImportCandidate;
  importLoading: boolean;
  importUnavailableMessage: string;
  importingCandidateId?: string;
  testing: boolean;
  validation?: ValidationResult;
  onAcceptImportHttpWarning(candidate: ImportCandidate): Promise<void>;
  onImportCandidate(candidate: ImportCandidate): Promise<void>;
  onLoadImports(): Promise<void>;
  onSubmit(values: ConnectionFormValues): Promise<void>;
  onTest(): Promise<void>;
  onRemove(connection: ConnectionMetadata): void;
}
