// ---------------------------------------------------------------------------
// Core
// ---------------------------------------------------------------------------

export type Brand<TName extends string> = string & { readonly __brand: TName };

export type ConnectionId = Brand<"ConnectionId">;
export type TabId = Brand<"TabId">;
export type TransferId = Brand<"TransferId">;
export type OperationId = Brand<"OperationId">;

export type ProviderTemplateId =
  | "aws-s3"
  | "cloudflare-r2"
  | "minio"
  | "backblaze-b2"
  | "wasabi"
  | "digitalocean-spaces"
  | "tigris"
  | "custom";

export type AddressingMode = "path" | "virtual";
export type ConnectionStatus = "verified" | "unverified" | "loading" | "error";
export type SecretStorageKind = "safe-storage" | "keyring" | "plaintext";
export type BucketStatus = "verified" | "unverified" | "loading" | "error";
export type RowType = "prefix" | "object" | "folder-marker";
export type SortColumn = "name" | "type" | "size" | "lastModified" | "storageClass";
export type SortDirection = "asc" | "desc";
export type ConflictPolicy = "ask" | "overwrite" | "skip" | "rename" | "cancel";
export type RemoteConflictPolicy = Extract<ConflictPolicy, "overwrite" | "skip" | "cancel">;
export type RemoteCopyMode = "copy" | "move";
export type TransferStatus =
  | "queued"
  | "running"
  | "canceling"
  | "succeeded"
  | "failed"
  | "canceled"
  | "skipped";
export type OperationKind =
  | "download"
  | "upload"
  | "delete"
  | "copy"
  | "rename"
  | "tag-edit"
  | "metadata-rewrite";
export type OperationStatus = TransferStatus;
export type ConfirmationLevel = "plain" | "count" | "typed";
export type PreviewKind =
  | "text"
  | "json"
  | "csv"
  | "log"
  | "image"
  | "unsupported"
  | "too-large"
  | "error";
export type DesktopIntegrationMode = "portal" | "xdg-open" | "electron-shell";
export type ImportSourceKind = "aws" | "rclone";

// ---------------------------------------------------------------------------
// Diagnostics
// ---------------------------------------------------------------------------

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

export type NormalizedIpcResult<T> = { ok: true; value: T } | { ok: false; error: NormalizedError };

// ---------------------------------------------------------------------------
// Browser
// ---------------------------------------------------------------------------

export interface BrowseTabState {
  id: TabId;
  connectionId?: ConnectionId;
  bucket?: string;
  prefix: string;
  filterText: string;
  sort?: {
    column: SortColumn;
    direction: SortDirection;
    complete: boolean;
  };
  selectedKeys: string[];
  selectedRowIds?: string[];
  loaded: boolean;
  historyBack?: BrowseLocation[];
  historyForward?: BrowseLocation[];
}

export interface BrowseLocation {
  connectionId?: ConnectionId;
  bucket?: string;
  prefix: string;
}

export interface ObjectRow {
  id: string;
  type: RowType;
  key: string;
  displayName: string;
  size?: number;
  lastModified?: string;
  etag?: string;
  storageClass?: string;
  contentType?: string;
  selected?: boolean;
  status?: "normal" | "warning" | "error";
  error?: NormalizedError;
}

export interface ListPrefixInput {
  connectionId: ConnectionId;
  bucket: string;
  prefix: string;
  continuationToken?: string;
  requestId?: string;
}

export interface ListPrefixResult {
  bucket: string;
  prefix: string;
  rows: ObjectRow[];
  continuationToken?: string;
  isTruncated: boolean;
  loadedCount: number;
  statusMessage: string;
}

export interface FolderSizeInput {
  connectionId: ConnectionId;
  bucket: string;
  prefix: string;
}

export interface FolderSizeResult {
  bucket: string;
  prefix: string;
  objectCount: number;
  totalBytes: number;
}

export interface HeadObjectDetails {
  bucket: string;
  key: string;
  escapedKey: string;
  s3Uri: string;
  size?: number;
  lastModified?: string;
  etag?: string;
  checksum?: Record<string, string>;
  storageClass?: string;
  contentType?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  metadata: Record<string, string>;
  tags?: Record<string, string>;
  versioningWarning?: string;
  detectedRegion?: string;
}

export interface PreviewRequest {
  connectionId: ConnectionId;
  bucket: string;
  key: string;
  requestId?: string;
}

export interface PreviewResult {
  kind: PreviewKind;
  title: string;
  contentType?: string;
  bytesFetched: number;
  text?: string;
  dataUrl?: string;
  message?: string;
}

export interface DirectJumpResult {
  bucket: string;
  prefix: string;
  selectedKey?: string;
  treatedAs: "prefix" | "object";
  rows?: ListPrefixResult;
}

export interface LoadAllEstimate {
  estimatedObjects: number;
  estimatedListRequests: number;
  estimatedMemoryBytes: number;
  message: string;
}

// ---------------------------------------------------------------------------
// Connections
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// OperationReports
// ---------------------------------------------------------------------------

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
  /** Details are a preview; the complete results are in the local report archive. */
  detailsArchived?: boolean;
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

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------

export type CreateObjectKind = "folder" | "text-file";

export interface CreateObjectRequest {
  connectionId: ConnectionId;
  bucket: string;
  prefix: string;
  name: string;
  kind: CreateObjectKind;
  conflictPolicy: "cancel";
}

export type DownloadPathLayout = "selection" | "bucket";

export interface DownloadRequest {
  connectionId: ConnectionId;
  bucket: string;
  keys: string[];
  prefixes: string[];
  destination?: string;
  destinationKind?: "directory" | "file";
  pathLayout?: DownloadPathLayout;
  conflictPolicy: ConflictPolicy;
}

export interface UploadRequest {
  connectionId: ConnectionId;
  bucket: string;
  prefix: string;
  paths: string[];
  conflictPolicy: RemoteConflictPolicy;
}

export interface LocalUploadEntry {
  path: string;
  kind: "directory" | "file";
}

export interface DeletePlan {
  level: ConfirmationLevel;
  typedValue?: string;
  message: string;
  objectCount: number;
  prefixCount: number;
  preview: DeletePreviewItem[];
  remainingCount: number;
  versioningStatus: DeleteVersioningStatus;
  versioningWarning?: string;
}

export interface DeletePreviewItem {
  key: string;
  type: "Folder marker" | "Object" | "Prefix";
}

export type DeleteVersioningStatus = "checking" | "unknown" | "unversioned" | "versioned";

export interface RenamePlan {
  operation: RemoteCopyMode;
  sourceBucket: string;
  destinationBucket: string;
  sourcePrefix?: string;
  destinationPrefix?: string;
  remoteConflictPolicy: RemoteConflictPolicy;
  items: RenamePlanItem[];
  prefixItems?: RenamePrefixPlanItem[];
  requiresMultipartCopy: boolean;
  warning: string;
}

export interface RenamePrefixPlanItem {
  sourcePrefix: string;
  destinationPrefix: string;
}

export interface RenamePlanItem {
  sourceKey: string;
  destinationKey: string;
  size?: number;
  deleteOriginalAfterCopy: boolean;
}

export interface MetadataRewriteInput {
  connectionId: ConnectionId;
  bucket: string;
  key: string;
  storageClass?: string;
  contentType?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  userMetadata: Record<string, string>;
}

export interface PresignRequest {
  connectionId: ConnectionId;
  bucket: string;
  key: string;
  expiresInSeconds: number;
  filename?: string;
}

export interface PresignResult {
  url: string;
  expiresInSeconds: number;
  warnings: string[];
}

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------

export interface AppState {
  schemaVersion: number;
  activeTabId?: TabId;
  tabs: BrowseTabState[];
  layout: {
    inspectorOpen: boolean;
    transferDrawerOpen: boolean;
    diagnosticsOpen: boolean;
  };
  recentReports: OperationReport[];
}

export interface RendererSnapshot {
  config: RendererConfig;
  state: AppState;
  capabilities: CapabilityStatus;
  diagnostics: DiagnosticEntry[];
  transfers: TransferItem[];
}

export type NativeMenuCommand =
  | "new-connection"
  | "edit-connection"
  | "import-connections"
  | "new-tab"
  | "close-tab"
  | "download"
  | "upload"
  | "copy-key"
  | "copy-uri"
  | "rename-selection"
  | "delete-selection"
  | "select-all"
  | "toggle-inspector"
  | "toggle-transfers"
  | "toggle-diagnostics"
  | "back"
  | "forward"
  | "up"
  | "focus-path"
  | "refresh"
  | "command-palette";

export interface NativeMenuState {
  ready: boolean;
  activeConnection: boolean;
  activeTab: boolean;
  bucketOpen: boolean;
  importAvailable: boolean;
  loadedRowCount: number;
  selectedRowCount: number;
  objectContextFocused: boolean;
  transientSurfaceOpen: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  canGoUp: boolean;
  inspectorOpen: boolean;
  transferDrawerOpen: boolean;
  diagnosticsOpen: boolean;
  downloadPending: boolean;
}

export interface IpcEvents {
  "diagnostics:changed": DiagnosticEntry[];
  "transfers:changed": TransferItem[];
  "reports:changed": OperationReport[];
  "config:changed": RendererConfig;
  "state:changed": AppState;
  "menu:command": NativeMenuCommand;
}
