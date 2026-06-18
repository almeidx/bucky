/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "./api.js";
import { NORMALIZED_IPC_ERROR_PREFIX } from "../shared/constants.js";
import type { IpcEvents, NormalizedError } from "../shared/types.js";

const electronMock = vi.hoisted(() => ({
  exposed: new Map<string, unknown>(),
  listeners: new Map<string, Set<(...args: unknown[]) => void>>(),
  contextBridge: {
    exposeInMainWorld: vi.fn((name: string, api: unknown) => {
      electronMock.exposed.set(name, api);
    }),
  },
  ipcRenderer: {
    invoke: vi.fn(
      async (channel: string, ...args: unknown[]): Promise<unknown> => ({
        channel,
        args,
      }),
    ),
    on: vi.fn((channel: string, listener: (...args: unknown[]) => void) => {
      const listeners = electronMock.listeners.get(channel) ?? new Set();
      listeners.add(listener);
      electronMock.listeners.set(channel, listeners);
    }),
    off: vi.fn((channel: string, listener: (...args: unknown[]) => void) => {
      electronMock.listeners.get(channel)?.delete(listener);
    }),
  },
  webUtils: {
    getPathForFile: vi.fn((file: File) => `/tmp/uploads/${file.name}`),
  },
}));

const e2eMock = vi.hoisted(() => ({
  createE2eMockApi: vi.fn(() => ({})),
}));

vi.mock("electron", () => ({
  contextBridge: electronMock.contextBridge,
  ipcRenderer: electronMock.ipcRenderer,
  webUtils: electronMock.webUtils,
}));

vi.mock("./e2eMock.js", () => ({
  createE2eMockApi: e2eMock.createE2eMockApi,
}));

describe("preload bridge", () => {
  const originalE2eMock = process.env.BUCKY_E2E_MOCK;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    vi.resetModules();
    electronMock.exposed.clear();
    electronMock.listeners.clear();
    electronMock.contextBridge.exposeInMainWorld.mockClear();
    electronMock.ipcRenderer.invoke.mockClear();
    electronMock.ipcRenderer.on.mockClear();
    electronMock.ipcRenderer.off.mockClear();
    electronMock.webUtils.getPathForFile.mockClear();
    e2eMock.createE2eMockApi.mockClear();
    process.env.BUCKY_E2E_MOCK = "";
    process.env.NODE_ENV = "test";
  });

  afterEach(() => {
    process.env.BUCKY_E2E_MOCK = originalE2eMock;
    process.env.NODE_ENV = originalNodeEnv;
  });

  it("exposes the IPC-backed API through context isolation", async () => {
    const api = await loadPreloadApi();

    await api.snapshot();
    await api.providers();
    await api.capabilities();
    await api.createConnection({ displayName: "New" } as Parameters<
      BuckyApi["createConnection"]
    >[0]);
    await api.updateConnection({ id: "conn" } as Parameters<BuckyApi["updateConnection"]>[0]);
    await api.removeConnection("conn" as Parameters<BuckyApi["removeConnection"]>[0]);
    await api.importCandidates();
    await api.importConnection("aws:default", true);
    await api.testConnection("conn" as Parameters<BuckyApi["testConnection"]>[0]);
    await api.listBuckets("conn" as Parameters<BuckyApi["listBuckets"]>[0]);
    await api.deleteBucket("conn" as Parameters<BuckyApi["deleteBucket"]>[0], "bucket");
    await api.rememberBucketRegion(
      "conn" as Parameters<BuckyApi["rememberBucketRegion"]>[0],
      "bucket",
      "eu-west-1",
    );
    await api.bucketVersioning("conn" as Parameters<BuckyApi["bucketVersioning"]>[0], "bucket");
    await api.listPrefix({ prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0]);
    await api.cancelListPrefixRequest("list-1");
    await api.directJump("conn" as Parameters<BuckyApi["directJump"]>[0], "bucket", "logs/");
    await api.headObject(
      "conn" as Parameters<BuckyApi["headObject"]>[0],
      "bucket",
      "object.txt",
      true,
    );
    await api.preview({ key: "object.txt" } as Parameters<BuckyApi["preview"]>[0]);
    await api.cancelPreviewRequest("preview-1");
    await api.presign({ key: "object.txt" } as Parameters<BuckyApi["presign"]>[0]);
    await api.startDownload({ bucket: "bucket" } as Parameters<BuckyApi["startDownload"]>[0]);
    await api.startUpload({ bucket: "bucket" } as Parameters<BuckyApi["startUpload"]>[0]);
    await api.startDelete({
      connectionId: "conn",
      bucket: "bucket",
      keys: [],
      prefixes: [],
    } as unknown as Parameters<BuckyApi["startDelete"]>[0]);
    await api.startRename(
      "conn" as Parameters<BuckyApi["startRename"]>[0],
      { items: [] } as unknown as Parameters<BuckyApi["startRename"]>[1],
    );
    await api.startTagEdit({ key: "object.txt", tags: {} } as Parameters<
      BuckyApi["startTagEdit"]
    >[0]);
    await api.startMetadataRewrite({ key: "object.txt", userMetadata: {} } as Parameters<
      BuckyApi["startMetadataRewrite"]
    >[0]);
    await api.cancelTransfer("transfer-1" as Parameters<BuckyApi["cancelTransfer"]>[0]);
    await api.retryTransfer("transfer-2" as Parameters<BuckyApi["retryTransfer"]>[0]);
    await api.cancelOperation("operation-1" as Parameters<BuckyApi["cancelOperation"]>[0]);
    await api.retryOperation("operation-2" as Parameters<BuckyApi["retryOperation"]>[0]);
    await api.setDownloadPreferences("/tmp/downloads", false);
    await api.setRowSoftCeiling(500_000);
    await api.setVerboseLogging(true);
    await api.chooseDirectory("/tmp");
    await api.chooseSavePath("/tmp/object.txt");
    await api.chooseUploadPaths();
    await expect(api.droppedFilePaths([new File(["x"], "object.txt")])).resolves.toEqual([
      "/tmp/uploads/object.txt",
    ]);
    await api.localPathExists("/tmp/object.txt");
    await api.revealPath("/tmp/object.txt");
    await api.openPath("/tmp/object.txt");
    await api.updateTab({ id: "tab" } as Parameters<BuckyApi["updateTab"]>[0]);
    await api.closeTab("tab" as Parameters<BuckyApi["closeTab"]>[0]);
    await api.setLayout({ diagnosticsOpen: true } as Parameters<BuckyApi["setLayout"]>[0]);

    expect(e2eMock.createE2eMockApi).not.toHaveBeenCalled();
    expect(electronMock.contextBridge.exposeInMainWorld).toHaveBeenCalledWith("bucky", api);
    expect(electronMock.ipcRenderer.invoke.mock.calls.map((call) => call[0])).toEqual([
      "snapshot",
      "providers",
      "capabilities",
      "connection:create",
      "connection:update",
      "connection:remove",
      "import:candidates",
      "import:connection",
      "connection:test",
      "bucket:list",
      "bucket:delete",
      "bucket:remember-region",
      "bucket:versioning",
      "prefix:list",
      "prefix:list:cancel",
      "path:jump",
      "object:head",
      "object:preview",
      "object:preview:cancel",
      "object:presign",
      "operation:download",
      "operation:upload",
      "operation:delete",
      "operation:rename",
      "operation:tag-edit",
      "operation:metadata-rewrite",
      "transfer:cancel",
      "transfer:retry",
      "operation:cancel",
      "operation:retry",
      "config:set-download-preferences",
      "config:set-row-soft-ceiling",
      "config:set-verbose-logging",
      "platform:choose-directory",
      "platform:choose-save-path",
      "platform:choose-upload-paths",
      "platform:path-exists",
      "platform:reveal",
      "platform:open",
      "state:update-tab",
      "state:close-tab",
      "state:set-layout",
    ]);
    expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith("bucket:delete", "conn", "bucket");
    expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith(
      "bucket:remember-region",
      "conn",
      "bucket",
      "eu-west-1",
    );
    expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith("operation:rename", "conn", {
      items: [],
    });
    expect(electronMock.webUtils.getPathForFile).toHaveBeenCalledWith(expect.any(File));
  });

  it("extracts dropped upload paths from file and item lists", async () => {
    const api = await loadPreloadApi();
    const visibleFile = new File(["x"], "object.txt");
    const duplicateItem = {
      kind: "file",
      getAsFile: vi.fn(() => visibleFile),
    } as unknown as DataTransferItem;
    const directoryFile = new File([], "dropped-directory");
    const directoryItem = {
      kind: "file",
      getAsFile: vi.fn(() => directoryFile),
    } as unknown as DataTransferItem;
    const emptyDirectoryItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
    } as unknown as DataTransferItem;
    const textItem = {
      kind: "string",
      getAsFile: vi.fn(() => new File(["ignored"], "ignored.txt")),
    } as unknown as DataTransferItem;

    await expect(
      api.droppedFilePaths(
        [visibleFile],
        [duplicateItem, directoryItem, emptyDirectoryItem, textItem],
      ),
    ).resolves.toEqual(["/tmp/uploads/object.txt", "/tmp/uploads/dropped-directory"]);
    expect(duplicateItem.getAsFile).toHaveBeenCalledOnce();
    expect(directoryItem.getAsFile).toHaveBeenCalledOnce();
    expect(emptyDirectoryItem.getAsFile).toHaveBeenCalledOnce();
    expect(textItem.getAsFile).not.toHaveBeenCalled();
  });

  it("drops blank and invalid local paths from upload drops", async () => {
    const api = await loadPreloadApi();
    const blankFile = new File(["x"], "blank.txt");
    const invalidFile = new File(["x"], "invalid.txt");
    const validFile = new File(["x"], "valid.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file.name === "blank.txt") {
        return "";
      }
      if (file.name === "invalid.txt") {
        throw new Error("not backed by a local file");
      }
      return `/tmp/uploads/${file.name}`;
    });

    await expect(api.droppedFilePaths([blankFile, invalidFile, validFile])).resolves.toEqual([
      "/tmp/uploads/valid.txt",
    ]);
  });

  it("infers dropped directory roots from webkit directory entries", async () => {
    const api = await loadPreloadApi();
    const indexFile = new File(["html"], "index.html");
    const directChild = new File(["readme"], "README.md");
    const looseFile = new File(["loose"], "loose.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file === indexFile) {
        return "/tmp/local-site/nested/index.html";
      }
      if (file === directChild) {
        return "/tmp/local-site/README.md";
      }
      if (file === looseFile) {
        return "/tmp/loose.txt";
      }
      return "";
    });
    const indexEntry = makeFileEntry("index.html", "/local-site/nested/index.html", indexFile);
    const nestedEntry = makeDirectoryEntry("nested", "/local-site/nested", [[indexEntry], []]);
    const readmeEntry = makeFileEntry("README.md", "/local-site/README.md", directChild);
    const siteEntry = makeDirectoryEntry("local-site", "/local-site", [
      [nestedEntry, readmeEntry],
      [],
    ]);
    const directoryItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => siteEntry),
    } as unknown as DataTransferItem;
    const looseItem = {
      kind: "file",
      getAsFile: vi.fn(() => looseFile),
    } as unknown as DataTransferItem;

    await expect(
      api.droppedFilePaths([indexFile, looseFile], [directoryItem, looseItem]),
    ).resolves.toEqual(["/tmp/local-site", "/tmp/loose.txt"]);
    expect(directoryItem.getAsFile).toHaveBeenCalledOnce();
    expect(looseItem.getAsFile).toHaveBeenCalledOnce();
  });

  it("infers Windows dropped directory roots from multi-batch directory readers", async () => {
    const api = await loadPreloadApi();
    const configFile = new File(["{}"], "config.json");
    const peerFile = new File(["peer"], "peer.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file === configFile) {
        return "C:\\workspace\\site\\nested\\config.json";
      }
      if (file === peerFile) {
        return "C:\\workspace\\peer.txt";
      }
      return "";
    });
    const unreadableEntry = makeFailingFileEntry("missing.txt", "\\site\\missing.txt");
    const configEntry = makeFileEntry("config.json", "\\site\\nested\\config.json", configFile);
    const siteEntry = makeDirectoryEntry("site", "\\site", [[unreadableEntry], [configEntry], []]);
    const directoryItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => siteEntry),
    } as unknown as DataTransferItem;

    await expect(api.droppedFilePaths([configFile, peerFile], [directoryItem])).resolves.toEqual([
      "C:\\workspace\\site",
      "C:\\workspace\\peer.txt",
    ]);
    expect(directoryItem.getAsFile).toHaveBeenCalledOnce();
  });

  it("ignores dropped directories when descendant paths cannot identify a local root", async () => {
    const api = await loadPreloadApi();
    const rootFile = new File(["root"], "root.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file === rootFile) {
        return "/";
      }
      return "";
    });
    const rootEntry = makeFileEntry("root.txt", "/site/root.txt", rootFile);
    const siteEntry = makeDirectoryEntry("site", "/site", [[rootEntry], []]);
    const directoryItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => siteEntry),
    } as unknown as DataTransferItem;

    await expect(api.droppedFilePaths([], [directoryItem])).resolves.toEqual([]);
    expect(directoryItem.getAsFile).toHaveBeenCalledOnce();
  });

  it("handles direct and opaque dropped directory entry fallbacks", async () => {
    const api = await loadPreloadApi();
    const directDirectory = new File([], "direct-site");
    const entryOnlyFile = new File(["entry"], "entry-only.txt");
    const missingPathFile = new File(["missing"], "missing-path.txt");
    const fallbackFile = new File(["html"], "index.html");
    const namelessFile = new File(["x"], "nameless.txt");
    const missingNameFile = new File(["x"], "elsewhere.txt");
    const shortPathFile = new File(["x"], "short.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file === directDirectory) {
        return "/tmp/direct-site";
      }
      if (file === entryOnlyFile) {
        return "/tmp/entry-only.txt";
      }
      if (file === fallbackFile) {
        return "/tmp/name-fallback/nested/index.html";
      }
      if (file === namelessFile) {
        return "/tmp/nameless/nested/nameless.txt";
      }
      if (file === missingNameFile) {
        return "/tmp/elsewhere/nested/elsewhere.txt";
      }
      if (file === shortPathFile) {
        return "short.txt";
      }
      return "";
    });
    const directEntry = makeDirectoryEntry("direct-site", "/direct-site", []);
    const entryOnlyEntry = makeFileEntry("entry-only.txt", "/entry-only.txt", entryOnlyFile);
    const fallbackEntry = makeDirectoryEntry("name-fallback", undefined, [
      [
        makeFileEntry("missing-path.txt", undefined, missingPathFile),
        makeFileEntry("index.html", undefined, fallbackFile),
      ],
      [],
    ]);
    const namelessEntry = makeDirectoryEntry("", undefined, [
      [makeFileEntry("nameless.txt", undefined, namelessFile)],
      [],
    ]);
    const missingNameEntry = makeDirectoryEntry("not-in-path", undefined, [
      [makeFileEntry("elsewhere.txt", undefined, missingNameFile)],
      [],
    ]);
    const shortPathEntry = makeDirectoryEntry("short-root", "/short-root", [
      [makeFileEntry("short.txt", "/short-root/nested/short.txt", shortPathFile)],
      [],
    ]);
    const emptyEntry = makeDirectoryEntry("empty-site", "/empty-site", [[]]);
    const invalidEntryItem = {
      kind: "file",
      getAsFile: vi.fn(() => new File([], "invalid-entry")),
      webkitGetAsEntry: vi.fn(() => ({ isDirectory: true })),
    } as unknown as DataTransferItem;
    const directItem = {
      kind: "file",
      getAsFile: vi.fn(() => directDirectory),
      webkitGetAsEntry: vi.fn(() => directEntry),
    } as unknown as DataTransferItem;
    const entryOnlyItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => entryOnlyEntry),
    } as unknown as DataTransferItem;
    const fallbackItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => fallbackEntry),
    } as unknown as DataTransferItem;
    const namelessItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => namelessEntry),
    } as unknown as DataTransferItem;
    const missingNameItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => missingNameEntry),
    } as unknown as DataTransferItem;
    const shortPathItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => shortPathEntry),
    } as unknown as DataTransferItem;
    const emptyItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => emptyEntry),
    } as unknown as DataTransferItem;

    await expect(
      api.droppedFilePaths(
        [],
        [
          invalidEntryItem,
          directItem,
          entryOnlyItem,
          fallbackItem,
          namelessItem,
          missingNameItem,
          shortPathItem,
          emptyItem,
        ],
      ),
    ).resolves.toEqual(["/tmp/direct-site", "/tmp/name-fallback", "/tmp/entry-only.txt"]);
    expect(directItem.getAsFile).toHaveBeenCalledOnce();
    expect(entryOnlyItem.getAsFile).not.toHaveBeenCalled();
    expect(fallbackItem.getAsFile).toHaveBeenCalledOnce();
    expect(namelessItem.getAsFile).toHaveBeenCalledOnce();
    expect(missingNameItem.getAsFile).toHaveBeenCalledOnce();
    expect(shortPathItem.getAsFile).toHaveBeenCalledOnce();
    expect(emptyItem.getAsFile).toHaveBeenCalledOnce();
  });

  it("continues dropped directory inference after unreadable entry callbacks", async () => {
    const api = await loadPreloadApi();
    const mismatchedFile = new File(["html"], "index.html");
    const relativeFile = new File(["relative"], "file.txt");
    electronMock.webUtils.getPathForFile.mockImplementation((file: File) => {
      if (file === mismatchedFile) {
        return "/tmp/mismatch-root/site/index.html";
      }
      if (file === relativeFile) {
        return "workspace/relative-site/file.txt";
      }
      return "";
    });
    const unreadableFileEntry = makeFailingFileEntry("missing.txt", "/site/missing.txt");
    const emptyNestedEntry = makeDirectoryEntry("empty", "/site/empty", [[]]);
    const mismatchedEntry = makeFileEntry("index.html", "/other/index.html", mismatchedFile);
    const siteEntry = makeDirectoryEntry("site", "/site", [
      [unreadableFileEntry, emptyNestedEntry, mismatchedEntry],
      [],
    ]);
    const readFailureEntry = makeFailingDirectoryEntry("read-failure", "/read-failure");
    const relativeEntry = makeDirectoryEntry("relative-site", undefined, [
      [makeFileEntry("file.txt", undefined, relativeFile)],
      [],
    ]);
    const siteItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => siteEntry),
    } as unknown as DataTransferItem;
    const readFailureItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => readFailureEntry),
    } as unknown as DataTransferItem;
    const relativeItem = {
      kind: "file",
      getAsFile: vi.fn(() => null),
      webkitGetAsEntry: vi.fn(() => relativeEntry),
    } as unknown as DataTransferItem;

    await expect(
      api.droppedFilePaths([], [readFailureItem, siteItem, relativeItem]),
    ).resolves.toEqual(["/tmp/mismatch-root/site", "workspace/relative-site"]);
    expect(readFailureItem.getAsFile).toHaveBeenCalledOnce();
    expect(siteItem.getAsFile).toHaveBeenCalledOnce();
    expect(relativeItem.getAsFile).toHaveBeenCalledOnce();
  });

  it("uses the E2E mock API only when explicitly enabled under test", async () => {
    process.env.BUCKY_E2E_MOCK = "1";
    const api = await loadPreloadApi();

    expect(e2eMock.createE2eMockApi).toHaveBeenCalledOnce();
    expect(electronMock.contextBridge.exposeInMainWorld).toHaveBeenCalledWith("bucky", api);
    expect(electronMock.ipcRenderer.invoke).not.toHaveBeenCalled();
  });

  it("forwards main-process events and unsubscribes renderer listeners", async () => {
    const api = await loadPreloadApi();
    const transferPayload = [{ id: "transfer-1" }];
    const reportPayload = [{ id: "operation-1" }];
    const transferCallback = vi.fn();
    const reportCallback = vi.fn();
    const menuCallback = vi.fn();

    const unsubscribeTransfers = api.onTransfersChanged(transferCallback);
    const unsubscribeReports = api.onReportsChanged(reportCallback);
    const unsubscribeMenu = api.onNativeMenuCommand(menuCallback);

    await emitPreloadEvent("transfers:changed", transferPayload);
    await emitPreloadEvent("reports:changed", reportPayload);
    await emitPreloadEvent("menu:command", "refresh");
    unsubscribeTransfers();
    unsubscribeReports();
    unsubscribeMenu();
    await emitPreloadEvent("transfers:changed", [{ id: "transfer-2" }]);
    await emitPreloadEvent("reports:changed", [{ id: "operation-2" }]);
    await emitPreloadEvent("menu:command", "new-tab");

    expect(transferCallback).toHaveBeenCalledOnce();
    expect(transferCallback).toHaveBeenCalledWith(transferPayload);
    expect(reportCallback).toHaveBeenCalledOnce();
    expect(reportCallback).toHaveBeenCalledWith(reportPayload);
    expect(menuCallback).toHaveBeenCalledOnce();
    expect(menuCallback).toHaveBeenCalledWith("refresh");
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "transfers:changed",
      expect.any(Function),
    );
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "reports:changed",
      expect.any(Function),
    );
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith("menu:command", expect.any(Function));
  });

  it("deserializes structured normalized IPC errors", async () => {
    const api = await loadPreloadApi();
    const normalized: NormalizedError = {
      category: "network",
      title: "Network error",
      message: "Provider offline.",
      hint: "Check the endpoint and network connection.",
    };
    electronMock.ipcRenderer.invoke.mockRejectedValueOnce(
      new Error(
        `Error invoking remote method 'prefix:list': ${NORMALIZED_IPC_ERROR_PREFIX}${JSON.stringify(
          normalized,
        )}`,
      ),
    );

    await expect(
      api.listPrefix({ prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0]),
    ).rejects.toEqual(normalized);
  });

  it("preserves ordinary IPC errors without normalized payloads", async () => {
    const api = await loadPreloadApi();
    const error = new Error("plain failure");
    electronMock.ipcRenderer.invoke.mockRejectedValueOnce(error);

    await expect(
      api.listPrefix({ prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0]),
    ).rejects.toBe(error);
  });

  it("preserves primitive IPC rejections without normalized payloads", async () => {
    const api = await loadPreloadApi();
    electronMock.ipcRenderer.invoke.mockRejectedValueOnce("plain failure");

    await expect(
      api.listPrefix({ prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0]),
    ).rejects.toBe("plain failure");
  });

  it("preserves IPC errors with malformed normalized payloads", async () => {
    const api = await loadPreloadApi();
    const error = new Error(
      `Error invoking remote method 'prefix:list': ${NORMALIZED_IPC_ERROR_PREFIX}{not-json`,
    );
    electronMock.ipcRenderer.invoke.mockRejectedValueOnce(error);

    await expect(
      api.listPrefix({ prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0]),
    ).rejects.toBe(error);
  });

  it("refreshes snapshots for config, state, and diagnostics events", async () => {
    const api = await loadPreloadApi();
    const snapshot = { state: { tabs: [] } };
    electronMock.ipcRenderer.invoke.mockResolvedValue(snapshot);
    const callback = vi.fn();

    const unsubscribe = api.onSnapshotChanged(callback);

    await emitPreloadEvent("config:changed", {});
    await emitPreloadEvent("state:changed", {});
    await emitPreloadEvent("diagnostics:changed", {});
    unsubscribe();

    expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledTimes(3);
    expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith("snapshot");
    expect(callback).toHaveBeenCalledTimes(3);
    expect(callback).toHaveBeenCalledWith(snapshot);
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "config:changed",
      expect.any(Function),
    );
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "state:changed",
      expect.any(Function),
    );
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "diagnostics:changed",
      expect.any(Function),
    );
  });

  it("contains failed snapshot refreshes from main-process events", async () => {
    const api = await loadPreloadApi();
    const callback = vi.fn();
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    electronMock.ipcRenderer.invoke.mockRejectedValueOnce(new Error("snapshot unavailable"));
    process.on("unhandledRejection", onUnhandled);
    try {
      api.onSnapshotChanged(callback);

      await emitPreloadEvent("config:changed", {});
      await nextTick();

      expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith("snapshot");
      expect(callback).not.toHaveBeenCalled();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not deliver in-flight snapshot refreshes after unsubscribe", async () => {
    const api = await loadPreloadApi();
    const callback = vi.fn();
    const snapshot = { state: { tabs: [] } };
    const snapshotRefresh = deferred<unknown>();
    electronMock.ipcRenderer.invoke.mockReturnValueOnce(snapshotRefresh.promise);

    const unsubscribe = api.onSnapshotChanged(callback);
    await emitPreloadEvent("state:changed", {});
    unsubscribe();
    snapshotRefresh.resolve(snapshot);
    await nextTick();

    expect(callback).not.toHaveBeenCalled();
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "state:changed",
      expect.any(Function),
    );
  });
});

async function loadPreloadApi(): Promise<BuckyApi> {
  await import("./index.js");
  const api = electronMock.exposed.get("bucky");
  if (!api) {
    throw new Error("Preload did not expose window.bucky.");
  }
  return api as BuckyApi;
}

function makeFileEntry(name: string, fullPath: string | undefined, file: File): unknown {
  return {
    fullPath,
    isDirectory: false,
    isFile: true,
    name,
    file: vi.fn((success: (entryFile: File) => void) => success(file)),
  };
}

function makeFailingFileEntry(name: string, fullPath: string | undefined): unknown {
  return {
    fullPath,
    isDirectory: false,
    isFile: true,
    name,
    file: vi.fn((_success: (entryFile: File) => void, failure?: (error: unknown) => void) => {
      failure?.(new Error("entry file unavailable"));
    }),
  };
}

function makeDirectoryEntry(
  name: string,
  fullPath: string | undefined,
  batches: unknown[][],
): unknown {
  return {
    fullPath,
    isDirectory: true,
    isFile: false,
    name,
    createReader: () => {
      let index = 0;
      return {
        readEntries: vi.fn((success: (entries: unknown[]) => void) => {
          success(batches[index] ?? []);
          index += 1;
        }),
      };
    },
  };
}

function makeFailingDirectoryEntry(name: string, fullPath: string | undefined): unknown {
  return {
    fullPath,
    isDirectory: true,
    isFile: false,
    name,
    createReader: () => ({
      readEntries: vi.fn(
        (_success: (entries: unknown[]) => void, failure?: (error: unknown) => void) => {
          failure?.(new Error("directory unavailable"));
        },
      ),
    }),
  };
}

async function emitPreloadEvent<TName extends keyof IpcEvents>(
  channel: TName,
  payload: IpcEvents[TName] | unknown,
): Promise<void> {
  for (const listener of electronMock.listeners.get(channel) ?? []) {
    listener({}, payload);
  }
  await Promise.resolve();
}

function deferred<T>(): {
  promise: Promise<T>;
  resolve(value: T): void;
} {
  let resolve: ((value: T) => void) | undefined;
  const promise = new Promise<T>((innerResolve) => {
    resolve = innerResolve;
  });
  return {
    promise,
    resolve: (value) => resolve?.(value),
  };
}

async function nextTick(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}
