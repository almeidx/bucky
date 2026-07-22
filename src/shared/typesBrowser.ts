import type {
  ConnectionId,
  PreviewKind,
  RowType,
  SortColumn,
  SortDirection,
  TabId,
} from "./typesCore.js";
import type { NormalizedError } from "./typesDiagnostics.js";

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
