import { contextBridge, ipcRenderer } from "electron";
import type { BuckyApi } from "./api.js";
import type { IpcEvents } from "../shared/types.js";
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

function createIpcApi(): BuckyApi {
  return {
    snapshot: () => ipcRenderer.invoke("snapshot"),
    providers: () => ipcRenderer.invoke("providers"),
    capabilities: () => ipcRenderer.invoke("capabilities"),
    createConnection: (input) => ipcRenderer.invoke("connection:create", input),
    updateConnection: (input) => ipcRenderer.invoke("connection:update", input),
    removeConnection: (id) => ipcRenderer.invoke("connection:remove", id),
    importCandidates: () => ipcRenderer.invoke("import:candidates"),
    importConnection: (candidateId, acceptedHttpWarning) =>
      ipcRenderer.invoke("import:connection", candidateId, acceptedHttpWarning),
    testConnection: (id) => ipcRenderer.invoke("connection:test", id),
    listBuckets: (id) => ipcRenderer.invoke("bucket:list", id),
    rememberBucketRegion: (connectionId, bucket, region) =>
      ipcRenderer.invoke("bucket:remember-region", connectionId, bucket, region),
    bucketVersioning: (connectionId, bucket) =>
      ipcRenderer.invoke("bucket:versioning", connectionId, bucket),
    listPrefix: (input) => ipcRenderer.invoke("prefix:list", input),
    cancelListPrefixRequest: (requestId) => ipcRenderer.invoke("prefix:list:cancel", requestId),
    directJump: (connectionId, bucket, path) =>
      ipcRenderer.invoke("path:jump", connectionId, bucket, path),
    headObject: (connectionId, bucket, key, includeTags) =>
      ipcRenderer.invoke("object:head", connectionId, bucket, key, includeTags),
    preview: (request) => ipcRenderer.invoke("object:preview", request),
    cancelPreviewRequest: (requestId) => ipcRenderer.invoke("object:preview:cancel", requestId),
    presign: (request) => ipcRenderer.invoke("object:presign", request),
    startDownload: (request) => ipcRenderer.invoke("operation:download", request),
    startDelete: (plan) => ipcRenderer.invoke("operation:delete", plan),
    startRename: (connectionId, plan) => ipcRenderer.invoke("operation:rename", connectionId, plan),
    startTagEdit: (input) => ipcRenderer.invoke("operation:tag-edit", input),
    startMetadataRewrite: (input) => ipcRenderer.invoke("operation:metadata-rewrite", input),
    cancelTransfer: (id) => ipcRenderer.invoke("transfer:cancel", id),
    retryTransfer: (id) => ipcRenderer.invoke("transfer:retry", id),
    cancelOperation: (id) => ipcRenderer.invoke("operation:cancel", id),
    retryOperation: (id) => ipcRenderer.invoke("operation:retry", id),
    setDownloadPreferences: (directory, alwaysAsk) =>
      ipcRenderer.invoke("config:set-download-preferences", directory, alwaysAsk),
    setRowSoftCeiling: (ceiling) => ipcRenderer.invoke("config:set-row-soft-ceiling", ceiling),
    setVerboseLogging: (verbose) => ipcRenderer.invoke("config:set-verbose-logging", verbose),
    chooseDirectory: (defaultPath) => ipcRenderer.invoke("platform:choose-directory", defaultPath),
    chooseSavePath: (defaultPath) => ipcRenderer.invoke("platform:choose-save-path", defaultPath),
    localPathExists: (path) => ipcRenderer.invoke("platform:path-exists", path),
    revealPath: (path) => ipcRenderer.invoke("platform:reveal", path),
    openPath: (path) => ipcRenderer.invoke("platform:open", path),
    updateTab: (tab) => ipcRenderer.invoke("state:update-tab", tab),
    closeTab: (tabId) => ipcRenderer.invoke("state:close-tab", tabId),
    setLayout: (layout) => ipcRenderer.invoke("state:set-layout", layout),
    onTransfersChanged: (callback) => onEvent("transfers:changed", callback),
    onReportsChanged: (callback) => onEvent("reports:changed", callback),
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
