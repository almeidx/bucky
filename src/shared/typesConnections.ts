import type {
  AddressingMode,
  ConnectionId,
  ConnectionStatus,
  DesktopIntegrationMode,
  ImportSourceKind,
  ProviderTemplateId,
  SecretStorageKind,
} from "./typesCore.js";
import type { ValidationResult } from "./typesDiagnostics.js";

export interface ProviderTemplate {
  id: ProviderTemplateId;
  name: string;
  endpointHint: string;
  regionHint: string;
  addressingHint: AddressingMode;
  notes: string;
}

export interface SecretPayload {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  sessionExpiresAt?: string;
}

export interface StoredPlaintextSecret extends SecretPayload {
  disclosureAcceptedAt: string;
}

export interface StoredSafeStorageSecret {
  version: 1;
  ciphertext: string;
}

export interface ConnectionMetadata {
  id: ConnectionId;
  displayName: string;
  provider: ProviderTemplateId;
  endpoint: string;
  region: string;
  addressing: AddressingMode;
  maskedAccessKeyId: string;
  customCaBundlePath?: string;
  skipTlsVerify: boolean;
  acceptedHttpWarning: boolean;
  acceptedTlsWarning: boolean;
  pinnedBuckets: string[];
  bucketRegions: Record<string, string>;
  status: ConnectionStatus;
  lastValidation?: ValidationResult;
  secretStorage: SecretStorageKind;
  safeStorageSecret?: StoredSafeStorageSecret;
  plaintextSecret?: StoredPlaintextSecret;
  createdAt: string;
  updatedAt: string;
}

export interface AppConfig {
  schemaVersion: number;
  rowSoftCeiling: number;
  defaultDownloadDirectory?: string;
  alwaysAskDownloadDirectory: boolean;
  verboseLogging: boolean;
  connections: ConnectionMetadata[];
}

export type RendererConnectionMetadata = Omit<
  ConnectionMetadata,
  "safeStorageSecret" | "plaintextSecret"
>;

export interface RendererConfig extends Omit<AppConfig, "connections"> {
  connections: RendererConnectionMetadata[];
}

export interface CreateConnectionInput {
  displayName: string;
  provider: ProviderTemplateId;
  endpoint: string;
  region: string;
  addressing: AddressingMode;
  customCaBundlePath?: string;
  skipTlsVerify: boolean;
  acceptedHttpWarning: boolean;
  acceptedTlsWarning: boolean;
  acceptPlaintextStorage?: boolean;
  pinnedBuckets: string[];
  secret: SecretPayload;
}

export interface UpdateConnectionInput extends Partial<CreateConnectionInput> {
  id: ConnectionId;
}

export interface ImportCandidate {
  id: string;
  source: ImportSourceKind;
  profileName: string;
  displayName: string;
  provider?: ProviderTemplateId;
  endpoint?: string;
  region?: string;
  addressing?: AddressingMode;
  maskedAccessKeyId?: string;
  hasSecret: boolean;
  requiresHttpWarning?: boolean;
  unavailableReason?: string;
}

export interface CapabilityStatus {
  keyringAvailable: boolean;
  importAwsReadable: boolean;
  importRcloneReadable: boolean;
  desktopIntegration: DesktopIntegrationMode;
  warnings: string[];
}
