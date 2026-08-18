import type {
  ConfirmationLevel,
  ConflictPolicy,
  ConnectionId,
  RemoteConflictPolicy,
  RemoteCopyMode,
} from "./typesCore.js";

export type CreateObjectKind = "folder" | "text-file";

export interface CreateObjectRequest {
  connectionId: ConnectionId;
  bucket: string;
  prefix: string;
  name: string;
  kind: CreateObjectKind;
  conflictPolicy: "cancel";
}

export type {
  DeleteObjectOutcome,
  OperationDetail,
  OperationReport,
  TransferItem,
} from "./typesOperationReports.js";

export interface DownloadRequest {
  connectionId: ConnectionId;
  bucket: string;
  keys: string[];
  prefixes: string[];
  destination?: string;
  destinationKind?: "directory" | "file";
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
  examples: string[];
  versioningWarning?: string;
}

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
