import type {
  ConnectionMetadata,
  ImportCandidate,
  ValidationResult,
} from "../../../../shared/types.js";
import type { ConnectionDialogDraft } from "../../state/dialogConnectionState.js";

export type ConnectionFormValues = ConnectionDialogDraft;

export interface ConnectionFormProps {
  announceValidation?: boolean;
  connection?: ConnectionMetadata;
  draft?: ConnectionFormValues;
  error?: string;
  importAvailable: boolean;
  importCandidates?: ImportCandidate[];
  importError?: string;
  importHttpWarningCandidate?: ImportCandidate;
  importPlaintextCandidate?: ImportCandidate;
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
  onLoadImports(): Promise<void>;
  onSubmit(values: ConnectionFormValues): Promise<void>;
  onTest(): Promise<void>;
  onRemove(connection: ConnectionMetadata, draft: ConnectionFormValues): void;
}
