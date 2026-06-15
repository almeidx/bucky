import { ipcMain } from "electron";
import {
  DEFAULT_PRESIGN_SECONDS,
  MAX_SIGV4_PRESIGN_SECONDS,
  NORMALIZED_IPC_ERROR_PREFIX,
} from "../shared/constants.js";
import { PROVIDER_TEMPLATES } from "../shared/providers.js";
import type {
  AppConfig,
  AppState,
  BrowseLocation,
  BrowseTabState,
  ConnectionMetadata,
  ConnectionId,
  CreateConnectionInput,
  ListPrefixInput,
  OperationId,
  PresignRequest,
  PreviewRequest,
  RendererConfig,
  RendererSnapshot,
  SecretPayload,
  TabId,
  TransferId,
  UpdateConnectionInput,
} from "../shared/types.js";
import { getProviderTemplate } from "../shared/providers.js";
import { ConfigStore } from "./configStore.js";
import { normalizeError } from "./errors.js";
import { discoverImportCandidates, loadImportMaterial } from "./importers.js";
import { OperationQueue } from "./operationQueue.js";
import {
  chooseDirectory,
  chooseSavePath,
  chooseUploadPaths,
  localPathExists,
  openPath,
  revealPath,
} from "./platform.js";
import { S3Adapter } from "./s3Adapter.js";
import { SecretStore } from "./secretStore.js";
import type { Logger } from "./logger.js";
import type { CapabilityStatus } from "../shared/types.js";

export interface IpcContext {
  configStore: ConfigStore;
  stateStore: {
    snapshot: AppState;
    updateTab(tab: BrowseTabState): Promise<AppState>;
    closeTab(tabId: TabId): Promise<AppState>;
    setLayout(layout: AppState["layout"]): Promise<AppState>;
  };
  secretStore: SecretStore;
  s3: S3Adapter;
  queue: OperationQueue;
  logger: Logger;
  capabilities(): Promise<CapabilityStatus>;
  broadcast(): Promise<void>;
}

export function registerIpc(context: IpcContext): void {
  const prefixListControllers = new Map<string, AbortController>();
  const previewControllers = new Map<string, AbortController>();
  ipcMain.handle("snapshot", async () => snapshot(context));
  ipcMain.handle("providers", async () => PROVIDER_TEMPLATES);
  ipcMain.handle("capabilities", async () => context.capabilities());
  ipcMain.handle("connection:create", async (_event, input: unknown) => {
    const normalizedInput = normalizeCreateConnectionInput(input);
    assertAcceptedHttpWarningForCreate(normalizedInput);
    const connection = await context.configStore.upsertConnection(normalizedInput);
    await context.secretStore.saveSecret(connection, normalizedInput.secret);
    await context.broadcast();
    return snapshot(context);
  });
  ipcMain.handle("connection:update", async (_event, input: unknown) => {
    const normalizedInput = normalizeUpdateConnectionInput(input);
    const existingConnection = context.configStore.findConnection(normalizedInput.id);
    if (!existingConnection) {
      throw new Error(CONNECTION_NOT_FOUND_ERROR);
    }
    assertAcceptedHttpWarningForUpdate(normalizedInput, existingConnection);
    const connection = await context.configStore.upsertConnection(normalizedInput);
    if (normalizedInput.secret) {
      await context.secretStore.saveSecret(connection, normalizedInput.secret);
    }
    await context.broadcast();
    return snapshot(context);
  });
  ipcMain.handle("connection:remove", async (_event, id: unknown) => {
    const connectionId = normalizeConnectionId(id);
    const connection = context.configStore.findConnection(connectionId);
    if (connection) {
      await context.secretStore.deleteSecret(connection);
    }
    await context.configStore.removeConnection(connectionId);
    await context.broadcast();
    return snapshot(context);
  });
  ipcMain.handle("import:candidates", async () => (await discoverImportCandidates()).candidates);
  ipcMain.handle(
    "import:connection",
    async (_event, candidateId: unknown, acceptedHttpWarning: unknown = false) => {
      const material = await loadImportMaterial(normalizeRequiredImportCandidateId(candidateId));
      if (!material) {
        throw new Error("Selected import source has no readable secret material.");
      }
      const secret = normalizeSecretPayload(material.secret);
      if (!secret) {
        throw new Error("Selected import source has no readable secret material.");
      }
      const endpoint = material.candidate.endpoint ?? "";
      const provider = material.candidate.provider ?? "custom";
      const importRequiresHttpWarning =
        material.candidate.requiresHttpWarning === true ||
        requiresHttpCredentialWarning(endpoint, hasSecretMaterial(secret));
      const acceptedImportHttpWarning = acceptedHttpWarning === true;
      if (importRequiresHttpWarning && !acceptedImportHttpWarning) {
        throw new Error("Import requires explicit acceptance of the unencrypted HTTP warning.");
      }
      const template = getProviderTemplate(provider);
      const connection = await context.configStore.upsertConnection({
        displayName: material.candidate.displayName,
        provider,
        endpoint: endpoint || template.endpointHint,
        region: material.candidate.region ?? template.regionHint,
        addressing: material.candidate.addressing ?? template.addressingHint,
        skipTlsVerify: false,
        acceptedHttpWarning: importRequiresHttpWarning ? acceptedImportHttpWarning : false,
        pinnedBuckets: [],
        secret,
      });
      await context.secretStore.saveSecret(connection, secret);
      await context.broadcast();
      return snapshot(context);
    },
  );
  ipcMain.handle("connection:test", async (_event, id: unknown) => {
    const result = await context.s3.testConnection(normalizeConnectionId(id));
    await context.broadcast();
    return result;
  });
  ipcMain.handle("bucket:list", async (_event, id: unknown) =>
    context.s3.listBuckets(normalizeConnectionId(id)),
  );
  ipcMain.handle("bucket:delete", async (_event, connectionId: unknown, bucket: unknown) => {
    try {
      await context.s3.deleteBucket(
        normalizeConnectionId(connectionId),
        normalizeBucketName(bucket),
      );
    } catch (error) {
      throwNormalizedIpcError(error, "delete bucket");
    }
  });
  ipcMain.handle(
    "bucket:remember-region",
    async (_event, connectionId: unknown, bucket: unknown, region: unknown) => {
      await context.s3.rememberBucketRegion(
        normalizeConnectionId(connectionId),
        normalizeBucketName(bucket),
        normalizeRequiredString(region, "Region"),
      );
      await context.broadcast();
      return snapshot(context);
    },
  );
  ipcMain.handle("bucket:versioning", async (_event, connectionId: unknown, bucket: unknown) =>
    context.s3.bucketVersioning(normalizeConnectionId(connectionId), normalizeBucketName(bucket)),
  );
  ipcMain.handle("prefix:list", async (_event, input: unknown) => {
    const normalizedInput = normalizeListPrefixInput(input);
    const requestId = normalizedInput.requestId;
    const controller = requestId ? new AbortController() : undefined;
    if (requestId && controller) {
      prefixListControllers.set(requestId, controller);
    }
    try {
      return await context.s3.listPrefix(normalizedInput, { abortSignal: controller?.signal });
    } catch (error) {
      throwNormalizedIpcError(error, "list prefix");
    } finally {
      if (requestId && prefixListControllers.get(requestId) === controller) {
        prefixListControllers.delete(requestId);
      }
    }
  });
  ipcMain.handle("prefix:list:cancel", async (_event, requestId: unknown) => {
    const normalizedRequestId = normalizeRequiredRequestId(requestId);
    prefixListControllers.get(normalizedRequestId)?.abort();
    prefixListControllers.delete(normalizedRequestId);
  });
  ipcMain.handle(
    "path:jump",
    async (_event, connectionId: unknown, bucket: unknown, path: unknown) =>
      context.s3.directJump(
        normalizeConnectionId(connectionId),
        normalizeBucketName(bucket),
        normalizeRequiredPath(path),
      ),
  );
  ipcMain.handle(
    "object:head",
    async (_event, connectionId: unknown, bucket: unknown, key: unknown, includeTags?: unknown) =>
      context.s3.headObject(
        normalizeConnectionId(connectionId),
        normalizeBucketName(bucket),
        normalizeRequiredObjectKey(key),
        includeTags === true,
      ),
  );
  ipcMain.handle("object:preview", async (_event, request: unknown) => {
    const normalizedRequest = normalizePreviewRequest(request);
    const requestId = normalizedRequest.requestId;
    const controller = requestId ? new AbortController() : undefined;
    if (requestId && controller) {
      previewControllers.set(requestId, controller);
    }
    try {
      return await context.s3.preview(normalizedRequest, { abortSignal: controller?.signal });
    } finally {
      if (requestId && previewControllers.get(requestId) === controller) {
        previewControllers.delete(requestId);
      }
    }
  });
  ipcMain.handle("object:preview:cancel", async (_event, requestId: unknown) => {
    const normalizedRequestId = normalizeRequiredRequestId(requestId);
    previewControllers.get(normalizedRequestId)?.abort();
    previewControllers.delete(normalizedRequestId);
  });
  ipcMain.handle("object:presign", async (_event, request) =>
    context.s3.presign(normalizePresignRequest(request)),
  );
  ipcMain.handle("operation:download", async (_event, request: unknown) =>
    context.queue.startDownload(
      normalizeOperationObjectInput(request, INVALID_DOWNLOAD_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("operation:upload", async (_event, request: unknown) =>
    context.queue.startUpload(
      normalizeOperationObjectInput(request, INVALID_UPLOAD_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("operation:delete", async (_event, plan: unknown) =>
    context.queue.startDelete(
      normalizeOperationObjectInput(plan, INVALID_DELETE_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("operation:rename", async (_event, connectionId: unknown, plan: unknown) =>
    context.queue.startRename(
      normalizeConnectionId(connectionId),
      normalizeOperationObjectInput(plan, INVALID_RENAME_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("operation:tag-edit", async (_event, input: unknown) =>
    context.queue.startTagEdit(
      normalizeOperationObjectInput(input, INVALID_TAG_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("operation:metadata-rewrite", async (_event, input: unknown) =>
    context.queue.startMetadataRewrite(
      normalizeOperationObjectInput(input, INVALID_METADATA_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("transfer:cancel", async (_event, id: unknown) =>
    context.queue.cancelTransfer(normalizeRequiredTransferId(id)),
  );
  ipcMain.handle("transfer:retry", async (_event, id: unknown) =>
    context.queue.retryTransfer(normalizeRequiredTransferId(id)),
  );
  ipcMain.handle("operation:cancel", async (_event, id: unknown) =>
    context.queue.cancelOperation(normalizeRequiredOperationId(id)),
  );
  ipcMain.handle("operation:retry", async (_event, id: unknown) =>
    context.queue.retryOperation(normalizeRequiredOperationId(id)),
  );
  ipcMain.handle(
    "config:set-download-preferences",
    async (_event, directory: unknown, alwaysAsk: unknown) => {
      await context.configStore.setDefaultDownloadDirectory(
        normalizeOptionalDownloadDirectory(directory),
        normalizeRequiredBoolean(alwaysAsk, "Download always-ask preference"),
      );
      await context.broadcast();
      return snapshot(context);
    },
  );
  ipcMain.handle("config:set-row-soft-ceiling", async (_event, ceiling: unknown) => {
    await context.configStore.setRowSoftCeiling(normalizeRowSoftCeiling(ceiling));
    await context.broadcast();
    return snapshot(context);
  });
  ipcMain.handle("config:set-verbose-logging", async (_event, verbose: unknown) => {
    const enabled = await context.configStore.setVerboseLogging(
      normalizeRequiredBoolean(verbose, "Verbose logging preference"),
    );
    context.logger.setVerbose(enabled);
    await context.broadcast();
    return snapshot(context);
  });
  ipcMain.handle("platform:choose-directory", async (_event, defaultPath?: string) =>
    chooseDirectory(normalizeOptionalLocalPath(defaultPath)),
  );
  ipcMain.handle("platform:choose-save-path", async (_event, defaultPath?: string) =>
    chooseSavePath(normalizeOptionalLocalPath(defaultPath)),
  );
  ipcMain.handle("platform:choose-upload-paths", async () => chooseUploadPaths());
  ipcMain.handle("platform:path-exists", async (_event, path: unknown) =>
    localPathExists(normalizeRequiredLocalPath(path)),
  );
  ipcMain.handle("platform:reveal", async (_event, path: unknown) =>
    revealPath(normalizeRequiredLocalPath(path)),
  );
  ipcMain.handle("platform:open", async (_event, path: unknown) =>
    openPath(normalizeRequiredLocalPath(path)),
  );
  ipcMain.handle("state:update-tab", async (_event, tab: unknown) => {
    const state = await context.stateStore.updateTab(normalizeStateTab(tab));
    await context.broadcast();
    return state;
  });
  ipcMain.handle("state:close-tab", async (_event, tabId: unknown) => {
    const state = await context.stateStore.closeTab(normalizeRequiredTabId(tabId));
    await context.broadcast();
    return state;
  });
  ipcMain.handle("state:set-layout", async (_event, layout: unknown) => {
    const state = await context.stateStore.setLayout(normalizeStateLayout(layout));
    await context.broadcast();
    return state;
  });
}

const HTTP_WARNING_ERROR =
  "Connection requires explicit acceptance of the unencrypted HTTP warning.";
const CONNECTION_NOT_FOUND_ERROR = "Connection not found.";
const INVALID_CONNECTION_INPUT_ERROR = "Connection input must be an object.";
const INVALID_CONNECTION_ID_ERROR = "Connection update requires a string connection id.";
const INVALID_SECRET_ERROR =
  "Connection credentials require string access key ID and secret access key.";
const INVALID_LIST_PREFIX_INPUT_ERROR = "Prefix list input must be an object.";
const INVALID_PREVIEW_INPUT_ERROR = "Preview request input must be an object.";
const INVALID_REQUEST_ID_ERROR = "Request id must be a non-empty string.";
const INVALID_TRANSFER_ID_ERROR = "Transfer id must be a non-empty string.";
const INVALID_OPERATION_ID_ERROR = "Operation id must be a non-empty string.";
const INVALID_IMPORT_CANDIDATE_ID_ERROR = "Import candidate id must be a non-empty string.";
const INVALID_CONTINUATION_TOKEN_ERROR = "Continuation token must be a non-empty string.";
const INVALID_LOCAL_PATH_ERROR = "Local path must be a non-empty string.";
const INVALID_PRESIGN_INPUT_ERROR = "Presign request input must be an object.";
const INVALID_DOWNLOAD_DIRECTORY_ERROR = "Download directory must be a string.";
const INVALID_ROW_SOFT_CEILING_ERROR = "Row soft ceiling must be a positive finite number.";
const INVALID_STATE_TAB_ERROR = "State tab input must be an object.";
const INVALID_STATE_LAYOUT_ERROR = "State layout input must be an object.";
const INVALID_TAB_ID_ERROR = "Tab id must be a non-empty string.";
const INVALID_SELECTED_KEYS_ERROR = "Selected keys entries must be strings.";
const INVALID_SELECTED_ROW_IDS_ERROR = "Selected row ids entries must be strings.";
const INVALID_HISTORY_ERROR = "Navigation history must be an array.";
const INVALID_HISTORY_ITEM_ERROR = "Navigation history entries must be objects.";
const INVALID_PROVIDER_ERROR = "Connection provider is not supported.";
const INVALID_ADDRESSING_ERROR = "Connection addressing mode is not supported.";
const INVALID_PINNED_BUCKETS_ERROR = "Pinned buckets must be an array.";
const INVALID_PINNED_BUCKET_ERROR = "Pinned bucket names must be non-empty strings.";
const INVALID_DOWNLOAD_OPERATION_INPUT_ERROR = "Download operation input must be an object.";
const INVALID_UPLOAD_OPERATION_INPUT_ERROR = "Upload operation input must be an object.";
const INVALID_DELETE_OPERATION_INPUT_ERROR = "Delete operation input must be an object.";
const INVALID_RENAME_OPERATION_INPUT_ERROR = "Rename operation input must be an object.";
const INVALID_TAG_OPERATION_INPUT_ERROR = "Tag edit operation input must be an object.";
const INVALID_METADATA_OPERATION_INPUT_ERROR =
  "Metadata rewrite operation input must be an object.";

function normalizeListPrefixInput(input: unknown): ListPrefixInput {
  if (!isRecord(input)) {
    throw new Error(INVALID_LIST_PREFIX_INPUT_ERROR);
  }
  const request: ListPrefixInput = {
    connectionId: normalizeConnectionId(input.connectionId),
    bucket: normalizeBucketName(input.bucket),
    prefix: normalizeRequiredPrefix(input.prefix),
  };
  const continuationToken = normalizeOptionalContinuationToken(input.continuationToken);
  if (continuationToken) {
    request.continuationToken = continuationToken;
  }
  const requestId = normalizeOptionalRequestId(input.requestId);
  if (requestId) {
    request.requestId = requestId;
  }
  return request;
}

function normalizePreviewRequest(input: unknown): PreviewRequest {
  if (!isRecord(input)) {
    throw new Error(INVALID_PREVIEW_INPUT_ERROR);
  }
  const request: PreviewRequest = {
    connectionId: normalizeConnectionId(input.connectionId),
    bucket: normalizeBucketName(input.bucket),
    key: normalizeRequiredObjectKey(input.key),
  };
  const requestId = normalizeOptionalRequestId(input.requestId);
  if (requestId) {
    request.requestId = requestId;
  }
  return request;
}

function normalizePresignRequest(input: unknown): PresignRequest {
  if (!isRecord(input)) {
    throw new Error(INVALID_PRESIGN_INPUT_ERROR);
  }
  const request: PresignRequest = {
    connectionId: normalizeConnectionId(input.connectionId),
    bucket: normalizeBucketName(input.bucket),
    key: normalizeRequiredObjectKey(input.key),
    expiresInSeconds: normalizePresignExpiry(input.expiresInSeconds),
  };
  if (typeof input.filename === "string") {
    request.filename = input.filename;
  }
  return request;
}

function normalizeOperationObjectInput(input: unknown, message: string): Record<string, unknown> {
  if (!isRecord(input)) {
    throw new Error(message);
  }
  return input;
}

function normalizePresignExpiry(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_PRESIGN_SECONDS;
  }
  return Math.max(1, Math.min(Math.floor(parsed), MAX_SIGV4_PRESIGN_SECONDS));
}

function normalizeOptionalRequestId(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  return normalizeRequiredRequestId(value);
}

function normalizeRequiredRequestId(value: unknown): string {
  return normalizeRequiredId(value, INVALID_REQUEST_ID_ERROR);
}

function normalizeRequiredTransferId(value: unknown): TransferId {
  return normalizeRequiredId(value, INVALID_TRANSFER_ID_ERROR) as TransferId;
}

function normalizeRequiredOperationId(value: unknown): OperationId {
  return normalizeRequiredId(value, INVALID_OPERATION_ID_ERROR) as OperationId;
}

function normalizeRequiredImportCandidateId(value: unknown): string {
  return normalizeRequiredId(value, INVALID_IMPORT_CANDIDATE_ID_ERROR);
}

function normalizeRequiredTabId(value: unknown): TabId {
  return normalizeRequiredId(value, INVALID_TAB_ID_ERROR) as TabId;
}

function normalizeRequiredId(value: unknown, message: string): string {
  if (typeof value !== "string") {
    throw new Error(message);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(message);
  }
  return trimmed;
}

function normalizeOptionalContinuationToken(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(INVALID_CONTINUATION_TOKEN_ERROR);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(INVALID_CONTINUATION_TOKEN_ERROR);
  }
  return trimmed;
}

function normalizeOptionalLocalPath(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    return undefined;
  }
  return value.trim() ? value : undefined;
}

function normalizeOptionalDownloadDirectory(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(INVALID_DOWNLOAD_DIRECTORY_ERROR);
  }
  return value.trim() ? value : undefined;
}

function normalizeRequiredLocalPath(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(INVALID_LOCAL_PATH_ERROR);
  }
  return value;
}

function normalizeRowSoftCeiling(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(INVALID_ROW_SOFT_CEILING_ERROR);
  }
  return Math.floor(value);
}

function normalizeRequiredBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean.`);
  }
  return value;
}

function normalizeStateTab(input: unknown): BrowseTabState {
  if (!isRecord(input)) {
    throw new Error(INVALID_STATE_TAB_ERROR);
  }
  const tab: BrowseTabState = {
    id: normalizeRequiredTabId(input.id),
    prefix: normalizeRequiredStateString(input.prefix, "Tab prefix"),
    filterText: normalizeRequiredStateString(input.filterText, "Tab filter text"),
    selectedKeys: normalizeSelectedKeys(input.selectedKeys),
    loaded: normalizeRequiredBoolean(input.loaded, "Tab loaded state"),
  };
  const selectedRowIds = normalizeSelectedRowIds(input.selectedRowIds);
  if (selectedRowIds !== undefined) {
    tab.selectedRowIds = selectedRowIds;
  }
  const connectionId = normalizeOptionalStateId(input.connectionId, "Connection id");
  if (connectionId) {
    tab.connectionId = connectionId as ConnectionId;
  }
  const bucket = normalizeOptionalStateId(input.bucket, "Bucket");
  if (bucket) {
    tab.bucket = bucket;
  }
  const sort = normalizeStateSort(input.sort);
  if (sort) {
    tab.sort = sort;
  }
  const historyBack = normalizeOptionalNavigationHistory(input.historyBack);
  if (historyBack) {
    tab.historyBack = historyBack;
  }
  const historyForward = normalizeOptionalNavigationHistory(input.historyForward);
  if (historyForward) {
    tab.historyForward = historyForward;
  }
  return tab;
}

function normalizeStateLayout(input: unknown): AppState["layout"] {
  if (!isRecord(input)) {
    throw new Error(INVALID_STATE_LAYOUT_ERROR);
  }
  return {
    inspectorOpen: normalizeRequiredBoolean(input.inspectorOpen, "Inspector open state"),
    transferDrawerOpen: normalizeRequiredBoolean(
      input.transferDrawerOpen,
      "Transfer drawer open state",
    ),
    diagnosticsOpen: normalizeRequiredBoolean(input.diagnosticsOpen, "Diagnostics open state"),
  };
}

function normalizeRequiredStateString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  return value;
}

function normalizeOptionalStateId(value: unknown, label: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  return normalizeRequiredString(value, label);
}

function normalizeSelectedKeys(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new Error("Selected keys must be an array.");
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new Error(INVALID_SELECTED_KEYS_ERROR);
    }
    return item;
  });
}

function normalizeSelectedRowIds(value: unknown): string[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new Error("Selected row ids must be an array.");
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new Error(INVALID_SELECTED_ROW_IDS_ERROR);
    }
    return item;
  });
}

function normalizeStateSort(value: unknown): BrowseTabState["sort"] {
  if (value === undefined) {
    return undefined;
  }
  if (!isRecord(value)) {
    throw new Error("Sort state must be an object.");
  }
  if (!isSortColumn(value.column)) {
    throw new Error("Sort column is not supported.");
  }
  if (value.direction !== "asc" && value.direction !== "desc") {
    throw new Error("Sort direction is not supported.");
  }
  return {
    column: value.column,
    direction: value.direction,
    complete: normalizeRequiredBoolean(value.complete, "Sort complete state"),
  };
}

function normalizeOptionalNavigationHistory(value: unknown): BrowseLocation[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new Error(INVALID_HISTORY_ERROR);
  }
  return value.map(normalizeNavigationHistoryItem);
}

function normalizeNavigationHistoryItem(value: unknown): BrowseLocation {
  if (!isRecord(value)) {
    throw new Error(INVALID_HISTORY_ITEM_ERROR);
  }
  const item: BrowseLocation = {
    prefix: normalizeRequiredStateString(value.prefix, "Navigation history prefix"),
  };
  const connectionId = normalizeOptionalStateId(value.connectionId, "Connection id");
  if (connectionId) {
    item.connectionId = connectionId as ConnectionId;
  }
  const bucket = normalizeOptionalStateId(value.bucket, "Bucket");
  if (bucket) {
    item.bucket = bucket;
  }
  return item;
}

function normalizeConnectionId(value: unknown): ConnectionId {
  return normalizeRequiredString(value, "Connection id") as ConnectionId;
}

function normalizeBucketName(value: unknown): string {
  return normalizeRequiredString(value, "Bucket");
}

function normalizeRequiredPrefix(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Prefix must be a string.");
  }
  return value;
}

function normalizeRequiredPath(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Path must be a string.");
  }
  return value;
}

function normalizeRequiredString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must not be empty.`);
  }
  return trimmed;
}

function normalizeRequiredObjectKey(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Object key must be a string.");
  }
  return value;
}

function isSortColumn(value: unknown): value is NonNullable<BrowseTabState["sort"]>["column"] {
  return (
    value === "name" ||
    value === "type" ||
    value === "size" ||
    value === "lastModified" ||
    value === "storageClass"
  );
}

function throwNormalizedIpcError(error: unknown, operation: string): never {
  throw new Error(
    `${NORMALIZED_IPC_ERROR_PREFIX}${JSON.stringify(normalizeError(error, operation))}`,
  );
}

function normalizeCreateConnectionInput(input: unknown): CreateConnectionInput {
  if (!isRecord(input)) {
    throw new Error(INVALID_CONNECTION_INPUT_ERROR);
  }
  const secret = normalizeSecretPayload(input.secret);
  if (!secret) {
    throw new Error(INVALID_SECRET_ERROR);
  }
  return {
    displayName: normalizeConnectionMetadataString(input.displayName, "Connection display name"),
    provider: normalizeProviderTemplateId(input.provider),
    endpoint: normalizeConnectionMetadataString(input.endpoint, "Connection endpoint"),
    region: normalizeConnectionMetadataString(input.region, "Connection region"),
    addressing: normalizeAddressingMode(input.addressing),
    customCaBundlePath: normalizeOptionalConnectionMetadataString(
      input.customCaBundlePath,
      "Custom CA bundle path",
    ),
    skipTlsVerify: input.skipTlsVerify === true,
    acceptedHttpWarning: input.acceptedHttpWarning === true,
    pinnedBuckets: normalizePinnedBuckets(input.pinnedBuckets),
    secret,
  };
}

function normalizeUpdateConnectionInput(input: unknown): UpdateConnectionInput {
  if (!isRecord(input)) {
    throw new Error(INVALID_CONNECTION_INPUT_ERROR);
  }
  if (typeof input.id !== "string" || !input.id.trim()) {
    throw new Error(INVALID_CONNECTION_ID_ERROR);
  }
  const normalized: UpdateConnectionInput = {
    id: input.id.trim() as ConnectionId,
  };
  if (input.displayName !== undefined) {
    normalized.displayName = normalizeConnectionMetadataString(
      input.displayName,
      "Connection display name",
    );
  }
  if (input.provider !== undefined) {
    normalized.provider = normalizeProviderTemplateId(input.provider);
  }
  if (input.endpoint !== undefined) {
    normalized.endpoint = normalizeConnectionMetadataString(input.endpoint, "Connection endpoint");
  }
  if (input.region !== undefined) {
    normalized.region = normalizeConnectionMetadataString(input.region, "Connection region");
  }
  if (input.addressing !== undefined) {
    normalized.addressing = normalizeAddressingMode(input.addressing);
  }
  if (Object.hasOwn(input, "customCaBundlePath")) {
    normalized.customCaBundlePath = normalizeOptionalConnectionMetadataString(
      input.customCaBundlePath,
      "Custom CA bundle path",
    );
  }
  if (input.skipTlsVerify !== undefined) {
    normalized.skipTlsVerify = input.skipTlsVerify === true;
  }
  if (input.acceptedHttpWarning !== undefined) {
    normalized.acceptedHttpWarning = input.acceptedHttpWarning === true;
  }
  if (input.pinnedBuckets !== undefined) {
    normalized.pinnedBuckets = normalizePinnedBuckets(input.pinnedBuckets);
  }
  if (input.secret !== undefined) {
    const secret = normalizeSecretPayload(input.secret);
    if (!secret) {
      throw new Error(INVALID_SECRET_ERROR);
    }
    normalized.secret = secret;
  }
  return normalized;
}

function normalizeConnectionMetadataString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must not be empty.`);
  }
  return trimmed;
}

function normalizeOptionalConnectionMetadataString(
  value: unknown,
  label: string,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  return value.trim() ? value : undefined;
}

function normalizeProviderTemplateId(value: unknown): CreateConnectionInput["provider"] {
  if (typeof value === "string" && PROVIDER_TEMPLATES.some((template) => template.id === value)) {
    return value as CreateConnectionInput["provider"];
  }
  throw new Error(INVALID_PROVIDER_ERROR);
}

function normalizeAddressingMode(value: unknown): CreateConnectionInput["addressing"] {
  if (value === "path" || value === "virtual") {
    return value;
  }
  throw new Error(INVALID_ADDRESSING_ERROR);
}

function normalizePinnedBuckets(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new Error(INVALID_PINNED_BUCKETS_ERROR);
  }
  const buckets: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || !item.trim()) {
      throw new Error(INVALID_PINNED_BUCKET_ERROR);
    }
    const bucket = item.trim();
    if (!seen.has(bucket)) {
      seen.add(bucket);
      buckets.push(bucket);
    }
  }
  return buckets;
}

function normalizeSecretPayload(secret: unknown): SecretPayload | undefined {
  if (!isRecord(secret)) {
    return undefined;
  }
  const accessKeyId = normalizeCredentialString(secret.accessKeyId);
  const secretAccessKey = normalizeCredentialString(secret.secretAccessKey);
  if (!accessKeyId || !secretAccessKey) {
    return undefined;
  }
  const sessionToken = normalizeCredentialString(secret.sessionToken);
  const sessionExpiresAt = normalizeTimestamp(secret.sessionExpiresAt);
  return {
    accessKeyId,
    secretAccessKey,
    ...(sessionToken ? { sessionToken } : {}),
    ...(sessionExpiresAt ? { sessionExpiresAt } : {}),
  };
}

function normalizeCredentialString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function normalizeTimestamp(value: unknown): string | undefined {
  const normalized = normalizeCredentialString(value);
  if (!normalized) {
    return undefined;
  }
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
}

function assertAcceptedHttpWarningForCreate(input: CreateConnectionInput): void {
  if (
    requiresHttpCredentialWarning(input.endpoint, hasSecretMaterial(input.secret)) &&
    input.acceptedHttpWarning !== true
  ) {
    throw new Error(HTTP_WARNING_ERROR);
  }
}

function assertAcceptedHttpWarningForUpdate(
  input: UpdateConnectionInput,
  existing: ConnectionMetadata,
): void {
  const warningRelevant =
    input.endpoint !== undefined ||
    input.secret !== undefined ||
    input.acceptedHttpWarning !== undefined;
  if (!warningRelevant) {
    return;
  }
  const endpoint = input.endpoint ?? existing.endpoint;
  const hasSecret = input.secret ? hasSecretMaterial(input.secret) : hasStoredSecret(existing);
  const acceptedHttpWarning = input.acceptedHttpWarning ?? existing.acceptedHttpWarning;
  if (requiresHttpCredentialWarning(endpoint, hasSecret) && acceptedHttpWarning !== true) {
    throw new Error(HTTP_WARNING_ERROR);
  }
}

function requiresHttpCredentialWarning(endpoint: unknown, hasSecret: boolean): boolean {
  return (
    typeof endpoint === "string" && endpoint.trim().toLowerCase().startsWith("http://") && hasSecret
  );
}

function hasSecretMaterial(secret: SecretPayload | undefined): boolean {
  const secretAccessKey = typeof secret?.secretAccessKey === "string" ? secret.secretAccessKey : "";
  const sessionToken = typeof secret?.sessionToken === "string" ? secret.sessionToken : "";
  return Boolean(secretAccessKey.trim() || sessionToken.trim());
}

function hasStoredSecret(connection: ConnectionMetadata): boolean {
  return Boolean(
    connection.maskedAccessKeyId.trim() ||
    (connection.plaintextSecret && hasSecretMaterial(connection.plaintextSecret)),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export async function snapshot(context: IpcContext): Promise<RendererSnapshot> {
  return {
    config: rendererConfig(context.configStore.snapshot),
    state: context.stateStore.snapshot,
    capabilities: await context.capabilities(),
    diagnostics: context.logger.diagnostics,
    transfers: context.queue.transfers,
  };
}

function rendererConfig(config: AppConfig): RendererConfig {
  return {
    ...config,
    connections: config.connections.map(({ plaintextSecret: _plaintextSecret, ...connection }) => ({
      ...connection,
    })),
  };
}
