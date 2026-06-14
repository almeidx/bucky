import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { BuckyApi } from "./api.js";
import { NORMALIZED_IPC_ERROR_PREFIX } from "../shared/constants.js";
import type { IpcEvents, NormalizedError } from "../shared/types.js";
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

function droppedFilePath(file: File): string | undefined {
  try {
    const path = webUtils.getPathForFile(file);
    return path ? path : undefined;
  } catch {
    return undefined;
  }
}

function droppedFilePaths(files: File[], items: DataTransferItem[] = []): string[] {
  const paths = new Set<string>();
  const addFile = (file: File | null): void => {
    if (!file) {
      return;
    }
    const path = droppedFilePath(file);
    if (path) {
      paths.add(path);
    }
  };

  files.forEach(addFile);
  items.forEach((item) => {
    if (item.kind === "file") {
      addFile(item.getAsFile());
    }
  });
  return Array.from(paths);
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
    importConnection: (candidateId, acceptedHttpWarning) =>
      invokeIpc("import:connection", candidateId, acceptedHttpWarning),
    testConnection: (id) => invokeIpc("connection:test", id),
    listBuckets: (id) => invokeIpc("bucket:list", id),
    deleteBucket: (connectionId, bucket) => invokeIpc("bucket:delete", connectionId, bucket),
    rememberBucketRegion: (connectionId, bucket, region) =>
      invokeIpc("bucket:remember-region", connectionId, bucket, region),
    bucketVersioning: (connectionId, bucket) =>
      invokeIpc("bucket:versioning", connectionId, bucket),
    listPrefix: (input) => invokeIpc("prefix:list", input),
    cancelListPrefixRequest: (requestId) => invokeIpc("prefix:list:cancel", requestId),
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

const useE2eMock = process.env.BUCKY_E2E_MOCK === "1" && process.env.NODE_ENV === "test";
const api: BuckyApi = useE2eMock ? createE2eMockApi() : createIpcApi();

contextBridge.exposeInMainWorld("bucky", api);
