import {
  DEFAULT_CONNECTION_CONCURRENCY,
  DEFAULT_PRESIGN_SECONDS,
  DEFAULT_ROW_SOFT_CEILING,
  MAX_OBJECT_TAGS,
  MAX_SIGV4_PRESIGN_SECONDS,
  SINGLE_COPY_LIMIT_BYTES,
} from "./constants.js";
import type {
  AppConfig,
  AppState,
  BrowseTabState,
  ConfirmationLevel,
  DeletePlan,
  HeadObjectDetails,
  LoadAllEstimate,
  MetadataRewriteInput,
  ObjectRow,
  PresignRequest,
  RenamePlan,
  RenamePlanItem,
  RemoteCopyMode,
  RemoteConflictPolicy,
  RowType,
  SortColumn,
  SortDirection,
} from "./types.js";

export function nowIso(): string {
  return new Date().toISOString();
}

export function createId<T extends string>(prefix: string): string & { readonly __brand: T } {
  const crypto = globalThis.crypto;
  const id =
    typeof crypto?.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${id}` as string & { readonly __brand: T };
}

export function defaultConfig(): AppConfig {
  return {
    schemaVersion: 1,
    rowSoftCeiling: DEFAULT_ROW_SOFT_CEILING,
    alwaysAskDownloadDirectory: false,
    verboseLogging: false,
    connections: [],
  };
}

export function defaultState(): AppState {
  const tab = createDefaultTab();
  return {
    schemaVersion: 1,
    activeTabId: tab.id,
    tabs: [tab],
    layout: {
      inspectorOpen: true,
      transferDrawerOpen: true,
      diagnosticsOpen: false,
    },
    recentReports: [],
  };
}

export function createDefaultTab(): BrowseTabState {
  return {
    id: createId<"TabId">("tab"),
    prefix: "",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [],
    historyForward: [],
  };
}

export function parentPrefixFor(prefix: string): string {
  const withoutTrailingSlash = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
  const lastSeparator = withoutTrailingSlash.lastIndexOf("/");
  return lastSeparator >= 0 ? withoutTrailingSlash.slice(0, lastSeparator + 1) : "";
}

export function maskAccessKey(accessKeyId: string): string {
  if (accessKeyId.length <= 8) {
    return "*".repeat(accessKeyId.length);
  }
  return `${accessKeyId.slice(0, 4)}...${accessKeyId.slice(-4)}`;
}

export function escapeKeyForDisplay(key: string): string {
  return escapeUnsafeDisplayText(key, { escapeEdgeSpaces: true });
}

export function displayNameForKey(key: string, prefix: string, type: RowType): string {
  const normalized = key.startsWith(prefix) ? key.slice(prefix.length) : key;
  let displayName: string;
  if (type === "prefix") {
    displayName = normalized.endsWith("/") ? normalized.slice(0, -1) || "/" : normalized || "/";
  } else if (type === "folder-marker") {
    const withoutTrailing = normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
    displayName = withoutTrailing || "/";
  } else {
    const parts = normalized.split("/");
    displayName = parts.at(-1) || normalized || key;
  }
  return escapeRowDisplayName(displayName);
}

export function makeObjectRow(input: {
  key: string;
  prefix: string;
  type: RowType;
  size?: number;
  lastModified?: string;
  etag?: string;
  storageClass?: string;
  contentType?: string;
}): ObjectRow {
  return {
    id: `${input.type}:${input.key}`,
    type: input.type,
    key: input.key,
    displayName: displayNameForKey(input.key, input.prefix, input.type),
    size: input.size,
    lastModified: input.lastModified,
    etag: input.etag,
    storageClass: input.storageClass,
    contentType: input.contentType,
  };
}

export function objectDetailsToInspector(input: {
  bucket: string;
  key: string;
  size?: number;
  lastModified?: string;
  etag?: string;
  checksum?: Record<string, string>;
  storageClass?: string;
  contentType?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  metadata?: Record<string, string>;
  tags?: Record<string, string>;
  versioningWarning?: string;
  detectedRegion?: string;
}): HeadObjectDetails {
  return {
    bucket: input.bucket,
    key: input.key,
    escapedKey: escapeKeyForDisplay(input.key),
    s3Uri: `s3://${input.bucket}/${input.key}`,
    size: input.size,
    lastModified: input.lastModified,
    etag: input.etag,
    checksum: input.checksum,
    storageClass: input.storageClass,
    contentType: input.contentType,
    contentDisposition: input.contentDisposition,
    contentEncoding: input.contentEncoding,
    cacheControl: input.cacheControl,
    metadata: input.metadata ?? {},
    tags: input.tags,
    versioningWarning: input.versioningWarning,
    detectedRegion: input.detectedRegion,
  };
}

export function sanitizeControlText(value: string): string {
  return value
    .split("")
    .map((character) => escapeControlCharacter(character))
    .join("");
}

function escapeControlCharacter(character: string): string {
  const codePoint = character.codePointAt(0)!;
  const isUnsafeControl = isUnsafeControlCodePoint(codePoint);
  return isUnsafeControl ? `\\u${codePoint.toString(16).padStart(4, "0")}` : character;
}

function escapeRowDisplayName(value: string): string {
  return escapeUnsafeDisplayText(value, { escapeEdgeSpaces: true });
}

function escapeUnsafeDisplayText(value: string, options: { escapeEdgeSpaces: boolean }): string {
  const characters = Array.from(value);
  const firstNonSpace = characters.findIndex((character) => character !== " ");
  const lastNonSpace = characters.findLastIndex((character) => character !== " ");
  return characters
    .map((character, index) => {
      if (
        options.escapeEdgeSpaces &&
        character === " " &&
        (firstNonSpace === -1 || index < firstNonSpace || index > lastNonSpace)
      ) {
        return "\\u0020";
      }
      if (character === "\\") {
        return "\\\\";
      }
      if (character === "\n") {
        return "\\n";
      }
      if (character === "\r") {
        return "\\r";
      }
      if (character === "\t") {
        return "\\t";
      }
      return escapeControlCharacter(character);
    })
    .join("");
}

function isUnsafeControlCodePoint(codePoint: number): boolean {
  return (
    (codePoint >= 0 && codePoint <= 8) ||
    codePoint === 11 ||
    codePoint === 12 ||
    codePoint === 13 ||
    (codePoint >= 14 && codePoint <= 31) ||
    codePoint === 127 ||
    (codePoint >= 128 && codePoint <= 159)
  );
}

export function sanitizeLocalPathSegment(segment: string): string {
  const cleaned = sanitizeControlText(segment)
    .replaceAll("\n", "_")
    .replaceAll("\r", "_")
    .replaceAll("\t", "_")
    .replaceAll("\\", "_")
    .replaceAll("/", "_")
    .replaceAll("..", "_")
    .trim();
  return isReservedLocalPathName(cleaned) ? "_" : cleaned;
}

export function localRelativePathForKey(key: string, stripPrefix = ""): string[] {
  const relative = stripPrefix && key.startsWith(stripPrefix) ? key.slice(stripPrefix.length) : key;
  const parts = relative.split("/").filter(Boolean).map(sanitizeLocalPathSegment);
  return parts.length > 0 ? parts : ["_"];
}

function isReservedLocalPathName(name: string): boolean {
  const baseName = name.split(".")[0]!.toUpperCase();
  return (
    baseName === "" ||
    baseName === "CON" ||
    baseName === "PRN" ||
    baseName === "AUX" ||
    baseName === "NUL" ||
    /^COM[1-9]$/u.test(baseName) ||
    /^LPT[1-9]$/u.test(baseName)
  );
}

export function isMultipartEtag(etag?: string): boolean {
  if (!etag) {
    return false;
  }
  return /-[1-9]\d*"?$/u.test(etag);
}

export function isSinglePartMd5Etag(etag?: string): boolean {
  if (!etag || isMultipartEtag(etag)) {
    return false;
  }
  return /^"?[a-f0-9]{32}"?$/iu.test(etag);
}

export function isBucketVersioningVisible(status?: string): boolean {
  const normalized = status?.trim().toLowerCase();
  return normalized === "enabled" || normalized === "suspended";
}

export function integrityDecision(headers: {
  etag?: string;
  checksum?: Record<string, string | undefined>;
}): "checksum" | "single-part-md5" | "length-only" {
  if (headers.checksum && Object.values(headers.checksum).some(Boolean)) {
    return "checksum";
  }
  if (isSinglePartMd5Etag(headers.etag)) {
    return "single-part-md5";
  }
  return "length-only";
}

export function sortRows(
  rows: ObjectRow[],
  column: SortColumn,
  direction: SortDirection,
): ObjectRow[] {
  const sorted = [...rows].sort((left, right) => {
    const group = rowTypeRank(left.type) - rowTypeRank(right.type);
    if (group !== 0) {
      return group;
    }
    const multiplier = direction === "asc" ? 1 : -1;
    return compareByColumn(left, right, column) * multiplier;
  });
  return sorted;
}

function rowTypeRank(type: RowType): number {
  if (type === "prefix") {
    return 0;
  }
  if (type === "folder-marker") {
    return 1;
  }
  return 2;
}

function compareByColumn(left: ObjectRow, right: ObjectRow, column: SortColumn): number {
  if (column === "type") {
    return rowTypeRank(left.type) - rowTypeRank(right.type);
  }
  if (column === "size") {
    return (left.size ?? -1) - (right.size ?? -1);
  }
  if (column === "lastModified") {
    return Date.parse(left.lastModified ?? "0") - Date.parse(right.lastModified ?? "0");
  }
  if (column === "storageClass") {
    return (left.storageClass ?? "").localeCompare(right.storageClass ?? "");
  }
  return left.displayName.localeCompare(right.displayName, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

export function filterRows(rows: ObjectRow[], filterText: string): ObjectRow[] {
  const terms = filterText.trim().toLowerCase().split(/\s+/u).filter(Boolean);
  if (terms.length === 0) {
    return rows;
  }
  return rows.filter((row) => {
    const haystack =
      `${row.displayName}\n${row.key}\n${row.contentType ?? ""}\n${row.storageClass ?? ""}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export function estimateLoadAll(loadedCount: number, isTruncated: boolean): LoadAllEstimate {
  const estimatedObjects = isTruncated
    ? Math.max(loadedCount * 4, loadedCount + 1000)
    : loadedCount;
  const estimatedListRequests = Math.max(1, Math.ceil(estimatedObjects / 1000));
  const estimatedMemoryBytes = estimatedObjects * 320;
  return {
    estimatedObjects,
    estimatedListRequests,
    estimatedMemoryBytes,
    message: `About ${estimatedObjects.toLocaleString()} objects, ${estimatedListRequests.toLocaleString()} LIST requests, and ${formatBytes(
      estimatedMemoryBytes,
    )} RAM may be needed.`,
  };
}

export function deleteConfirmationPlan(input: {
  keys: string[];
  prefixes: string[];
  bucket: string;
  versioned?: boolean;
}): DeletePlan {
  const recursive = input.prefixes.length > 0;
  const count = input.keys.length + input.prefixes.length;
  let level: ConfirmationLevel = "plain";
  if (recursive) {
    level = "typed";
  } else if (count > 5) {
    level = "count";
  }
  const examples = [...input.keys, ...input.prefixes].slice(0, 5);
  const versioningWarning = input.versioned
    ? "This bucket appears versioned. Delete creates a delete marker and does not purge previous versions."
    : undefined;
  const typedValue = recursive
    ? input.prefixes.length === 1
      ? input.prefixes[0]
      : input.bucket
    : undefined;
  return {
    level,
    typedValue,
    examples,
    versioningWarning,
    message:
      level === "typed"
        ? `Recursive delete will enumerate ${input.prefixes.join(", ")} as it runs; the total is still being discovered. Type ${typedValue === input.bucket ? "the bucket name" : "the exact prefix"} before deleting.`
        : level === "count"
          ? `Delete ${count.toLocaleString()} selected objects?`
          : count > 1
            ? `Delete ${count.toLocaleString()} selected objects?`
            : `Delete ${examples[0] ?? "selected object"}?`,
  };
}

export function buildRenamePlan(input: {
  sourceBucket: string;
  destinationBucket: string;
  sourcePrefix?: string;
  currentPrefix?: string;
  destinationPrefix?: string;
  operation?: RemoteCopyMode;
  remoteConflictPolicy?: RemoteConflictPolicy;
  rows: ObjectRow[];
}): RenamePlan {
  const operation = input.operation ?? "move";
  const items: RenamePlanItem[] = input.rows
    .filter((row) => row.type !== "prefix")
    .map((row) => {
      const destinationPrefix = input.destinationPrefix ?? "";
      return {
        sourceKey: row.key,
        destinationKey: renameDestinationKeyForRow(
          row,
          destinationPrefix,
          input.currentPrefix ?? input.sourcePrefix ?? "",
        ),
        size: row.size,
        deleteOriginalAfterCopy: operation === "move",
      };
    });
  const prefixItems = input.rows
    .filter((row) => row.type === "prefix")
    .map((row) => ({
      sourcePrefix: row.key,
      destinationPrefix: input.destinationPrefix ?? "",
    }));
  return {
    operation,
    sourceBucket: input.sourceBucket,
    destinationBucket: input.destinationBucket,
    sourcePrefix: input.sourcePrefix,
    destinationPrefix: input.destinationPrefix,
    remoteConflictPolicy: input.remoteConflictPolicy ?? "cancel",
    items,
    prefixItems,
    requiresMultipartCopy: items.some((item) => (item.size ?? 0) > SINGLE_COPY_LIMIT_BYTES),
    warning:
      operation === "move"
        ? "S3 move is copy followed by delete. Originals are deleted only after their copy succeeds; partial failure may leave data in both places."
        : "S3 copy leaves originals in place. Partial failure may leave only some destination objects copied.",
  };
}

export function renameDestinationKeyForRow(
  row: ObjectRow,
  destinationPrefix: string,
  currentPrefix = "",
): string {
  if (row.type === "prefix") {
    return destinationPrefix || row.key;
  }
  return `${destinationPrefix}${renameObjectSuffix(row, currentPrefix)}`;
}

function renameObjectSuffix(row: ObjectRow, currentPrefix: string): string {
  if (currentPrefix && row.key.startsWith(currentPrefix)) {
    return row.key.slice(currentPrefix.length);
  }
  if (row.type === "folder-marker" && row.key.endsWith("/")) {
    const withoutTrailingSlash = row.key.slice(0, -1);
    const segmentStart = withoutTrailingSlash.lastIndexOf("/") + 1;
    return `${withoutTrailingSlash.slice(segmentStart)}/`;
  }
  const segmentStart = row.key.lastIndexOf("/") + 1;
  return row.key.slice(segmentStart) || row.key;
}

export function validateMetadataRewrite(input: MetadataRewriteInput): string[] {
  const warnings = [
    "Changing system or user metadata has no in-place API; Bucky rewrites the object server-side with CopyObject and MetadataDirective=REPLACE. This may change the ETag and creates a new version on versioned buckets.",
  ];
  const userMetadata = input.userMetadata;
  const metadataIsRecord = isRecord(userMetadata);
  const metadataEntries = metadataIsRecord ? Object.entries(userMetadata) : [];
  if (!metadataIsRecord) {
    warnings.push("User metadata must be an object.");
  }
  if (metadataEntries.some(([, value]) => typeof value !== "string")) {
    warnings.push("User metadata values must be strings.");
  }
  if (
    !input.contentType &&
    !input.contentDisposition &&
    !input.contentEncoding &&
    !input.cacheControl &&
    metadataEntries.length === 0
  ) {
    warnings.push("No metadata changes were provided.");
  }
  if (metadataEntries.some(([key]) => normalizeUserMetadataKey(key) === "")) {
    warnings.push("User metadata keys cannot be empty.");
  }
  if (
    metadataIsRecord &&
    hasCaseInsensitiveDuplicateKeys(input.userMetadata, normalizeUserMetadataKey)
  ) {
    warnings.push("User metadata keys are case-insensitive and must be unique.");
  }
  const restoreWarning = metadataRewriteRestoreWarning(input.storageClass);
  if (restoreWarning) {
    warnings.push(restoreWarning);
  }
  return warnings;
}

export function normalizeUserMetadataKey(key: string): string {
  return key.trim().replace(/^x-amz-meta-/iu, "");
}

export function normalizeUserMetadataRecord(
  record: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [normalizeUserMetadataKey(key), value]),
  );
}

function hasCaseInsensitiveDuplicateKeys(
  record: Record<string, unknown>,
  normalizeKey: (key: string) => string = (key) => key.trim(),
): boolean {
  const seen = new Set<string>();
  for (const key of Object.keys(record)) {
    const normalized = normalizeKey(key).toLowerCase();
    if (!normalized) {
      continue;
    }
    if (seen.has(normalized)) {
      return true;
    }
    seen.add(normalized);
  }
  return false;
}

export function metadataRewriteRestoreWarning(storageClass?: string): string | undefined {
  if (!storageClass) {
    return undefined;
  }
  const normalized = storageClass.replace(/[\s-]+/gu, "_").toUpperCase();
  if (
    normalized !== "GLACIER" &&
    normalized !== "DEEP_ARCHIVE" &&
    normalized !== "GLACIER_FLEXIBLE_RETRIEVAL"
  ) {
    return undefined;
  }
  return `Metadata rewrite is unavailable for ${storageClass} objects until they are restored first.`;
}

export function validateObjectTags(tags: unknown): string[] {
  const warnings: string[] = [];
  if (!isRecord(tags)) {
    return ["Tags must be an object."];
  }
  const entries = Object.entries(tags);
  if (entries.some(([, value]) => typeof value !== "string")) {
    warnings.push("Tag values must be strings.");
  }
  if (entries.length > MAX_OBJECT_TAGS) {
    warnings.push(
      `S3 objects can have at most ${MAX_OBJECT_TAGS} tags. Remove ${entries.length - MAX_OBJECT_TAGS} tag(s) before saving.`,
    );
  }
  if (entries.some(([key]) => key.trim() === "")) {
    warnings.push("Tag keys cannot be empty.");
  }
  if (hasCaseInsensitiveDuplicateKeys(tags)) {
    warnings.push("Tag keys are case-insensitive and must be unique.");
  }
  return warnings;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function contentDispositionForFilename(filename?: unknown): string | undefined {
  if (typeof filename !== "string") {
    return undefined;
  }
  const trimmed = filename.trim();
  const normalized = trimmed ? sanitizeContentDispositionFilename(trimmed) : undefined;
  if (!normalized) {
    return undefined;
  }
  const fallback = normalized
    .replace(/[^\x20-\x7e]/gu, "_")
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"');
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeRfc5987Value(normalized)}`;
}

export function clampPresignExpiry(
  request: PresignRequest,
  sessionExpiresAt?: string,
  hasSessionToken = Boolean(sessionExpiresAt),
): { expiresInSeconds: number; warnings: string[] } {
  const warnings: string[] = [];
  let max = MAX_SIGV4_PRESIGN_SECONDS;
  const requested = normalizePresignExpirySeconds(request.expiresInSeconds);
  if (hasSessionToken) {
    warnings.push(
      "This connection uses temporary credentials; the URL expires when the session token expires.",
    );
  }
  const sessionExpiry = sessionExpiresAt ? Date.parse(sessionExpiresAt) : undefined;
  if (sessionExpiry !== undefined && Number.isFinite(sessionExpiry)) {
    const remainingRaw = Math.floor((sessionExpiry - Date.now()) / 1000);
    if (remainingRaw <= 0) {
      warnings.push(
        "Session expiration is already past; refresh credentials before sharing this URL.",
      );
    }
    const remaining = Math.max(1, remainingRaw);
    max = Math.min(max, remaining);
  } else if (hasSessionToken && sessionExpiresAt) {
    warnings.push("Session expiration could not be parsed; expiry was not session-clamped.");
  }
  const expiresInSeconds = Math.max(1, Math.min(requested, max));
  if (expiresInSeconds !== requested) {
    warnings.push(`Expiry was clamped to ${formatDuration(expiresInSeconds)}.`);
  }
  return { expiresInSeconds, warnings };
}

function normalizePresignExpirySeconds(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.floor(parsed) : DEFAULT_PRESIGN_SECONDS;
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined) {
    return "-";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let value = bytes / 1024;
  let unit = units[0]!;
  for (const next of units.slice(1)) {
    if (value < 1024) {
      break;
    }
    value /= 1024;
    unit = next;
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${unit}`;
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }
  if (seconds < 3600) {
    return `${Math.round(seconds / 60)}m`;
  }
  if (seconds < 86_400) {
    return `${Math.round(seconds / 3600)}h`;
  }
  return `${Math.round(seconds / 86_400)}d`;
}

function encodeRfc5987Value(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/gu,
    (character) => `%${character.codePointAt(0)?.toString(16).toUpperCase().padStart(2, "0")}`,
  );
}

function sanitizeContentDispositionFilename(value: string): string {
  return [...value]
    .map((character) => {
      const codePoint = character.codePointAt(0);
      return character === "/" ||
        character === "\\" ||
        (codePoint !== undefined &&
          (codePoint <= 31 || codePoint === 127 || (codePoint >= 128 && codePoint <= 159)))
        ? "_"
        : character;
    })
    .join("");
}

export function connectionConcurrency(): number {
  return DEFAULT_CONNECTION_CONCURRENCY;
}
