/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { E2E_BOOT_RELEASE_CHANNEL, NORMALIZED_IPC_ERROR_PREFIX } from "../shared/constants.js";
import type { NormalizedError } from "../shared/types.js";
import type { BuckyApi } from "./api.js";
import {
  e2eMock,
  electronMock,
  emitPreloadEvent,
  loadPreloadApi,
  nextTick,
  resetPreloadTestHarness,
  restorePreloadTestEnvironment,
} from "./indexTestHarness.js";

const listPrefixRequest = { prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0];

describe("preload bridge", () => {
  beforeEach(() => {
    resetPreloadTestHarness();
  });

  afterEach(() => {
    restorePreloadTestEnvironment();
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
    await api.importConnection("aws:default", true, true);
    await api.testConnection("conn" as Parameters<BuckyApi["testConnection"]>[0]);
    await api.listBuckets("conn" as Parameters<BuckyApi["listBuckets"]>[0]);
    await api.deleteBucket("conn" as Parameters<BuckyApi["deleteBucket"]>[0], "bucket");
    await api.rememberBucketRegion(
      "conn" as Parameters<BuckyApi["rememberBucketRegion"]>[0],
      "bucket",
      "eu-west-1",
    );
    await api.bucketVersioning("conn" as Parameters<BuckyApi["bucketVersioning"]>[0], "bucket");
    await api.listPrefix(listPrefixRequest);
    const createRequest = {
      connectionId: "conn",
      bucket: "bucket",
      prefix: "",
      name: "notes.txt",
      kind: "text-file",
      conflictPolicy: "cancel",
    } as Parameters<BuckyApi["createObject"]>[0];
    await api.createObject(createRequest);
    await api.cancelListPrefixRequest("list-1");
    await api.calculateFolderSize({ prefix: "logs/" } as Parameters<
      BuckyApi["calculateFolderSize"]
    >[0]);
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
    await api.exportOperationReport(
      "operation-3" as Parameters<BuckyApi["exportOperationReport"]>[0],
    );
    await api.setDownloadPreferences("/tmp/downloads", false);
    await api.setRowSoftCeiling(500_000);
    await api.setVerboseLogging(true);
    await api.chooseDirectory("/tmp");
    await api.chooseSavePath("/tmp/object.txt");
    await api.chooseUploadPaths();
    await expect(api.droppedFilePaths([new File(["x"], "object.txt")])).resolves.toEqual([
      { path: "/tmp/uploads/object.txt", kind: "file" },
    ]);
    await api.localPathExists("/tmp/object.txt");
    await api.revealPath("/tmp/object.txt");
    await api.openPath("/tmp/object.txt");
    await api.updateTab({ id: "tab" } as Parameters<BuckyApi["updateTab"]>[0]);
    await api.closeTab("tab" as Parameters<BuckyApi["closeTab"]>[0]);
    await api.setLayout({ diagnosticsOpen: true } as Parameters<BuckyApi["setLayout"]>[0]);
    const menuState = { ready: true } as Parameters<BuckyApi["setNativeMenuState"]>[0];
    api.setNativeMenuState(menuState);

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
      "object:create",
      "prefix:list:cancel",
      "prefix:size",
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
      "operation:export-report",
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
    expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith("object:create", createRequest);
    expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith(
      "import:connection",
      "aws:default",
      true,
      true,
    );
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
    expect(electronMock.ipcRenderer.send).toHaveBeenCalledWith("menu:state", menuState);
  });

  it("uses the E2E mock API only when explicitly enabled under test", async () => {
    process.env.BUCKY_E2E_MOCK = "1";
    const api = await loadPreloadApi();

    expect(e2eMock.createE2eMockApi).toHaveBeenCalledOnce();
    expect(electronMock.contextBridge.exposeInMainWorld).toHaveBeenCalledWith("bucky", api);
    expect(electronMock.ipcRenderer.invoke).not.toHaveBeenCalled();
    expect(electronMock.ipcRenderer.once).not.toHaveBeenCalled();
    const menuState = { ready: true } as Parameters<BuckyApi["setNativeMenuState"]>[0];
    api.setNativeMenuState(menuState);
    expect(electronMock.ipcRenderer.send).toHaveBeenCalledWith("menu:state", menuState);
  });

  it("holds the E2E snapshot behind a one-shot Electron release signal", async () => {
    process.env.BUCKY_E2E_MOCK = "1";
    process.env.BUCKY_E2E_HOLD_BOOT = "1";

    await loadPreloadApi();

    expect(electronMock.ipcRenderer.once).toHaveBeenCalledWith(
      E2E_BOOT_RELEASE_CHANNEL,
      expect.any(Function),
    );
    expect(e2eMock.createE2eMockApi.mock.calls[0]?.[0]).toBeInstanceOf(Promise);
  });

  describe("main-process events", () => {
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
      expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
        "menu:command",
        expect.any(Function),
      );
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
      const snapshotRefresh = Promise.withResolvers<unknown>();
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

  describe("IPC errors", () => {
    it("rethrows structured normalized IPC results without rejecting Electron IPC", async () => {
      const api = await loadPreloadApi();
      const normalized: NormalizedError = {
        category: "network",
        title: "Network error",
        message: "Provider offline.",
        hint: "Check the endpoint and network connection.",
      };
      electronMock.ipcRenderer.invoke.mockResolvedValueOnce({ ok: false, error: normalized });

      await expect(api.listPrefix(listPrefixRequest)).rejects.toEqual(normalized);
    });

    it("unwraps successful structured IPC results", async () => {
      const api = await loadPreloadApi();
      const result = { bucket: "bucket", prefix: "", rows: [] };
      electronMock.ipcRenderer.invoke.mockResolvedValueOnce({ ok: true, value: result });

      await expect(api.listPrefix(listPrefixRequest)).resolves.toEqual(result);
    });

    it.each([
      { name: "ordinary Error rejections", rejection: new Error("plain failure") },
      { name: "primitive rejections", rejection: "plain failure" },
      {
        name: "malformed normalized payloads",
        rejection: new Error(
          `Error invoking remote method 'prefix:list': ${NORMALIZED_IPC_ERROR_PREFIX}{not-json`,
        ),
      },
    ])("preserves $name without normalized payloads", async ({ rejection }) => {
      const api = await loadPreloadApi();
      electronMock.ipcRenderer.invoke.mockRejectedValueOnce(rejection);

      await expect(api.listPrefix(listPrefixRequest)).rejects.toBe(rejection);
    });
  });
});
