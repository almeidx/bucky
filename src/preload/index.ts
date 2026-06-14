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

type DroppedFileSystemEntry = DroppedFileSystemDirectoryEntry | DroppedFileSystemFileEntry;

interface DroppedFileSystemDirectoryEntry {
  readonly fullPath?: string;
  readonly isDirectory: true;
  readonly isFile: false;
  readonly name: string;
  createReader(): {
    readEntries(
      success: (entries: DroppedFileSystemEntry[]) => void,
      failure?: (error: unknown) => void,
    ): void;
  };
}

interface DroppedFileSystemFileEntry {
  readonly fullPath?: string;
  readonly isDirectory: false;
  readonly isFile: true;
  readonly name: string;
  file(success: (file: File) => void, failure?: (error: unknown) => void): void;
}

async function droppedFilePaths(files: File[], items: DataTransferItem[] = []): Promise<string[]> {
  const paths = new Set<string>();
  const directoryPaths = new Set<string>();
  const addFile = (file: File | null | undefined, blockedDirectories = directoryPaths): void => {
    if (!file) {
      return;
    }
    const path = droppedFilePath(file);
    if (path && !isPathUnderAnyDirectory(path, blockedDirectories)) {
      paths.add(path);
    }
  };

  for (const item of items) {
    if (item.kind !== "file") {
      continue;
    }
    const entry = droppedEntryForItem(item);
    if (!entry?.isDirectory) {
      continue;
    }
    const directoryPath = await droppedDirectoryPath(item, entry);
    if (directoryPath) {
      directoryPaths.add(directoryPath);
      paths.add(directoryPath);
    }
  }
  files.forEach((file) => addFile(file));
  for (const item of items) {
    if (item.kind !== "file") {
      continue;
    }
    const entry = droppedEntryForItem(item);
    if (entry?.isDirectory) {
      continue;
    }
    if (entry?.isFile) {
      addFile(await droppedEntryFile(entry));
    } else {
      addFile(item.getAsFile());
    }
  }
  return Array.from(paths);
}

function droppedEntryForItem(item: DataTransferItem): DroppedFileSystemEntry | undefined {
  const rawEntry = (item as { webkitGetAsEntry?: () => unknown }).webkitGetAsEntry?.();
  return isDroppedEntry(rawEntry) ? rawEntry : undefined;
}

function isDroppedEntry(value: unknown): value is DroppedFileSystemEntry {
  return isDroppedDirectoryEntry(value) || isDroppedFileEntry(value);
}

function isDroppedDirectoryEntry(value: unknown): value is DroppedFileSystemDirectoryEntry {
  return (
    isRecord(value) &&
    value.isDirectory === true &&
    value.isFile === false &&
    typeof value.name === "string" &&
    typeof value.createReader === "function"
  );
}

function isDroppedFileEntry(value: unknown): value is DroppedFileSystemFileEntry {
  return (
    isRecord(value) &&
    value.isDirectory === false &&
    value.isFile === true &&
    typeof value.name === "string" &&
    typeof value.file === "function"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function droppedDirectoryPath(
  item: DataTransferItem,
  entry: DroppedFileSystemDirectoryEntry,
): Promise<string | undefined> {
  const directFile = item.getAsFile();
  const directPath = directFile ? droppedFilePath(directFile) : undefined;
  if (directPath) {
    return directPath;
  }
  const descendant = await firstLocalFileDescendant(entry);
  if (!descendant) {
    return undefined;
  }
  return inferDirectoryPathFromDescendant(entry, descendant.entry, descendant.path);
}

async function firstLocalFileDescendant(
  entry: DroppedFileSystemDirectoryEntry,
): Promise<{ entry: DroppedFileSystemFileEntry; path: string } | undefined> {
  for (const child of await readDroppedDirectory(entry)) {
    if (child.isFile) {
      const file = await droppedEntryFile(child);
      const path = file ? droppedFilePath(file) : undefined;
      if (path) {
        return { entry: child, path };
      }
      continue;
    }
    const descendant = await firstLocalFileDescendant(child);
    if (descendant) {
      return descendant;
    }
  }
  return undefined;
}

async function readDroppedDirectory(
  entry: DroppedFileSystemDirectoryEntry,
): Promise<DroppedFileSystemEntry[]> {
  const reader = entry.createReader();
  const entries: DroppedFileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<DroppedFileSystemEntry[]>((resolve) => {
      reader.readEntries(resolve, () => resolve([]));
    });
    if (batch.length === 0) {
      return entries;
    }
    entries.push(...batch);
  }
}

async function droppedEntryFile(entry: DroppedFileSystemFileEntry): Promise<File | undefined> {
  return new Promise((resolve) => {
    entry.file(resolve, () => resolve(undefined));
  });
}

function inferDirectoryPathFromDescendant(
  directory: DroppedFileSystemDirectoryEntry,
  descendant: DroppedFileSystemFileEntry,
  descendantPath: string,
): string | undefined {
  const relative = entryPathRelativeToDirectory(directory, descendant);
  if (relative) {
    return parentPath(descendantPath, relative.split("/").filter(Boolean).length);
  }
  return pathThroughNamedDirectory(descendantPath, directory.name);
}

function entryPathRelativeToDirectory(
  directory: DroppedFileSystemDirectoryEntry,
  descendant: DroppedFileSystemFileEntry,
): string | undefined {
  const directoryPath = normalizeEntryPath(directory.fullPath);
  const descendantPath = normalizeEntryPath(descendant.fullPath);
  if (!directoryPath || !descendantPath) {
    return undefined;
  }
  const prefix = `${directoryPath}/`;
  return descendantPath.startsWith(prefix) ? descendantPath.slice(prefix.length) : undefined;
}

function normalizeEntryPath(path: string | undefined): string | undefined {
  const normalized = path?.replace(/\\/gu, "/").replace(/^\/+|\/+$/gu, "");
  return normalized || undefined;
}

function parentPath(path: string, levels: number): string | undefined {
  let current = path.replace(/[/\\]+$/u, "");
  for (let index = 0; index < levels; index += 1) {
    const separator = Math.max(current.lastIndexOf("/"), current.lastIndexOf("\\"));
    if (separator <= 0) {
      return undefined;
    }
    current = current.slice(0, separator);
  }
  return current || undefined;
}

function pathThroughNamedDirectory(path: string, directoryName: string): string | undefined {
  if (!directoryName) {
    return undefined;
  }
  const normalizedPath = path.replace(/\\/gu, "/");
  const parts = normalizedPath.split("/");
  const directoryIndex = parts.lastIndexOf(directoryName);
  if (directoryIndex === -1) {
    return undefined;
  }
  const prefix = normalizedPath.startsWith("/") ? "/" : "";
  return `${prefix}${parts
    .slice(0, directoryIndex + 1)
    .filter(Boolean)
    .join("/")}`;
}

function isPathUnderAnyDirectory(path: string, directories: Set<string>): boolean {
  const normalizedPath = normalizeLocalPath(path);
  for (const directory of directories) {
    const normalizedDirectory = normalizeLocalPath(directory);
    if (
      normalizedPath === normalizedDirectory ||
      normalizedPath.startsWith(`${normalizedDirectory}/`)
    ) {
      return true;
    }
  }
  return false;
}

function normalizeLocalPath(path: string): string {
  return path.replace(/\\/gu, "/").replace(/\/+$/u, "");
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
