import { contextBridge, ipcRenderer } from "electron";
import type { BuckyApi } from "./api.js";
import { E2E_BOOT_RELEASE_CHANNEL, NORMALIZED_IPC_ERROR_PREFIX } from "../shared/constants.js";
import type {
  IpcEvents,
  NativeMenuState,
  NormalizedError,
  NormalizedIpcResult,
} from "../shared/types.js";
import { droppedFilePaths } from "./droppedFilePaths.js";
import { createE2eMockApi } from "./e2eMock.js";

function onEvent<TName extends keyof IpcEvents>(
  channel: TName,
  callback: (payload: IpcEvents[TName]) => void,
): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: IpcEvents[TName]) =>
    callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.off(channel, listener);
}

async function invokeIpc<T>(channel: string, ...args: unknown[]): Promise<T> {
  try {
    return (await ipcRenderer.invoke(channel, ...args)) as T;
  } catch (error) {
    throw deserializeIpcError(error);
  }
}

async function invokeNormalizedIpc<T>(channel: string, ...args: unknown[]): Promise<T> {
  const result = await invokeIpc<T | NormalizedIpcResult<T>>(channel, ...args);
  if (!isNormalizedIpcResult<T>(result)) {
    return result;
  }
  if (result.ok) {
    return result.value;
  }
  throw result.error;
}

function isNormalizedIpcResult<T>(value: unknown): value is NormalizedIpcResult<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    "ok" in value &&
    typeof value.ok === "boolean" &&
    (value.ok ? "value" in value : "error" in value)
  );
}

function deserializeIpcError(error: unknown): unknown {
  const message = error instanceof Error ? error.message : String(error);
  const prefixIndex = message.indexOf(NORMALIZED_IPC_ERROR_PREFIX);
  if (prefixIndex === -1) {
    return error;
  }
  const serialized = message.slice(prefixIndex + NORMALIZED_IPC_ERROR_PREFIX.length);
  try {
    return JSON.parse(serialized) as NormalizedError;
  } catch {
    return error;
  }
}

function createIpcApi(): BuckyApi {
  return {
    snapshot: () => invokeIpc("snapshot"),
    providers: () => invokeIpc("providers"),
    capabilities: () => invokeIpc("capabilities"),
    createConnection: (input) => invokeIpc("connection:create", input),
    updateConnection: (input) => invokeIpc("connection:update", input),
    removeConnection: (id) => invokeIpc("connection:remove", id),
    importCandidates: () => invokeIpc("import:candidates"),
    importConnection: (candidateId, acceptedHttpWarning, acceptPlaintextStorage) =>
      invokeIpc("import:connection", candidateId, acceptedHttpWarning, acceptPlaintextStorage),
    testConnection: (id) => invokeIpc("connection:test", id),
    listBuckets: (id) => invokeNormalizedIpc("bucket:list", id),
    deleteBucket: (connectionId, bucket) =>
      invokeNormalizedIpc("bucket:delete", connectionId, bucket),
    rememberBucketRegion: (connectionId, bucket, region) =>
      invokeIpc("bucket:remember-region", connectionId, bucket, region),
    bucketVersioning: (connectionId, bucket) =>
      invokeIpc("bucket:versioning", connectionId, bucket),
    listPrefix: (input) => invokeNormalizedIpc("prefix:list", input),
    createObject: (request) => invokeNormalizedIpc("object:create", request),
    cancelListPrefixRequest: (requestId) => invokeIpc("prefix:list:cancel", requestId),
    calculateFolderSize: (input) => invokeNormalizedIpc("prefix:size", input),
    directJump: (connectionId, bucket, path) => invokeIpc("path:jump", connectionId, bucket, path),
    headObject: (connectionId, bucket, key, includeTags) =>
      invokeIpc("object:head", connectionId, bucket, key, includeTags),
    preview: (request) => invokeIpc("object:preview", request),
    cancelPreviewRequest: (requestId) => invokeIpc("object:preview:cancel", requestId),
    presign: (request) => invokeIpc("object:presign", request),
    startDownload: (request) => invokeIpc("operation:download", request),
    startUpload: (request) => invokeIpc("operation:upload", request),
    startDelete: (plan) => invokeIpc("operation:delete", plan),
    startRename: (connectionId, plan) => invokeIpc("operation:rename", connectionId, plan),
    startTagEdit: (input) => invokeIpc("operation:tag-edit", input),
    startMetadataRewrite: (input) => invokeIpc("operation:metadata-rewrite", input),
    cancelTransfer: (id) => invokeIpc("transfer:cancel", id),
    retryTransfer: (id) => invokeIpc("transfer:retry", id),
    cancelOperation: (id) => invokeIpc("operation:cancel", id),
    retryOperation: (id) => invokeIpc("operation:retry", id),
    exportOperationReport: (id) => invokeIpc("operation:export-report", id),
    setDownloadPreferences: (directory, alwaysAsk) =>
      invokeIpc("config:set-download-preferences", directory, alwaysAsk),
    setRowSoftCeiling: (ceiling) => invokeIpc("config:set-row-soft-ceiling", ceiling),
    setVerboseLogging: (verbose) => invokeIpc("config:set-verbose-logging", verbose),
    chooseDirectory: (defaultPath) => invokeIpc("platform:choose-directory", defaultPath),
    chooseSavePath: (defaultPath) => invokeIpc("platform:choose-save-path", defaultPath),
    chooseUploadPaths: () => invokeIpc("platform:choose-upload-paths"),
    droppedFilePaths,
    localPathExists: (path) => invokeIpc("platform:path-exists", path),
    revealPath: (path) => invokeIpc("platform:reveal", path),
    openPath: (path) => invokeIpc("platform:open", path),
    updateTab: (tab) => invokeIpc("state:update-tab", tab),
    closeTab: (tabId) => invokeIpc("state:close-tab", tabId),
    setLayout: (layout) => invokeIpc("state:set-layout", layout),
    setNativeMenuState,
    onTransfersChanged: (callback) => onEvent("transfers:changed", callback),
    onReportsChanged: (callback) => onEvent("reports:changed", callback),
    onNativeMenuCommand: (callback) => onEvent("menu:command", callback),
    onSnapshotChanged: (callback) => {
      let subscribed = true;
      const refreshSnapshot = (): void => {
        void ipcRenderer
          .invoke("snapshot")
          .then((snapshot) => {
            if (subscribed) {
              callback(snapshot);
            }
          })
          .catch(() => undefined);
      };
      const unsubs = [
        onEvent("config:changed", refreshSnapshot),
        onEvent("state:changed", refreshSnapshot),
        onEvent("diagnostics:changed", refreshSnapshot),
      ];
      return () => {
        subscribed = false;
        unsubs.forEach((unsubscribe) => unsubscribe());
      };
    },
  };
}

function setNativeMenuState(state: NativeMenuState): void {
  ipcRenderer.send("menu:state", state);
}

const useE2eMock = process.env.BUCKY_E2E_MOCK === "1" && process.env.NODE_ENV === "test";
const holdE2eBoot = useE2eMock && process.env.BUCKY_E2E_HOLD_BOOT === "1";
const snapshotReady = holdE2eBoot
  ? new Promise<void>((resolve) => {
      ipcRenderer.once(E2E_BOOT_RELEASE_CHANNEL, () => resolve());
    })
  : Promise.resolve();
const api: BuckyApi = useE2eMock
  ? {
      ...createE2eMockApi(snapshotReady),
      setNativeMenuState,
      onNativeMenuCommand: (callback) => onEvent("menu:command", callback),
    }
  : createIpcApi();

contextBridge.exposeInMainWorld("bucky", api);
