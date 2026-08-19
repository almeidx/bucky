/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TabId } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { electronMock, getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

const mainWindowWebContents = Symbol("main-window-web-contents");

const appState = {
  schemaVersion: 1,
  activeTabId: "tab-1" as TabId,
  tabs: [],
  layout: {
    inspectorOpen: true,
    transferDrawerOpen: true,
    diagnosticsOpen: false,
  },
  recentReports: [],
};

const validTabInput = {
  id: "tab-1",
  prefix: "",
  filterText: "",
  selectedKeys: [],
  loaded: false,
};

function makeValidationHarness() {
  const queue = {
    transfers: [],
    startDownload: vi.fn(async () => ({ id: "op_download" })),
    startUpload: vi.fn(async () => ({ id: "op_upload" })),
    startDelete: vi.fn(async () => ({ id: "op_delete" })),
    startRename: vi.fn(async () => ({ id: "op_rename" })),
    startTagEdit: vi.fn(async () => ({ id: "op_tag" })),
    startMetadataRewrite: vi.fn(async () => ({ id: "op_metadata" })),
    cancelTransfer: vi.fn(),
    retryTransfer: vi.fn(async () => ({ id: "op_retry" })),
    cancelOperation: vi.fn(),
    retryOperation: vi.fn(async () => ({ id: "op_retry_operation" })),
  };
  const s3 = {
    rememberBucketRegion: vi.fn(async () => undefined),
    deleteBucket: vi.fn(async () => undefined),
    bucketVersioning: vi.fn(async () => "Enabled"),
    directJump: vi.fn(async () => ({ treatedAs: "prefix", rows: { rows: [] } })),
    headObject: vi.fn(async () => ({ key: " manifest.json " })),
  };
  const stateStore = {
    snapshot: appState,
    updateTab: vi.fn(async () => appState),
    closeTab: vi.fn(async () => appState),
    setLayout: vi.fn(async () => appState),
  };
  const configStore = {
    snapshot: {
      schemaVersion: 1,
      connections: [],
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
    },
    setDefaultDownloadDirectory: vi.fn(async () => undefined),
    setRowSoftCeiling: vi.fn(async () => undefined),
    setVerboseLogging: vi.fn(async (value: boolean) => value),
  };
  const logger = { diagnostics: [], setVerbose: vi.fn() };
  const context = {
    configStore,
    stateStore,
    s3,
    queue,
    logger,
    capabilities: vi.fn(async () => ({
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: true,
      desktopIntegration: "electron-shell",
      warnings: [],
    })),
    broadcast: vi.fn(async () => undefined),
    getMainWindow: () => ({ webContents: mainWindowWebContents }),
  } as unknown as IpcContext;

  return { configStore, context, logger, queue, s3, stateStore };
}

async function register(context: IpcContext): Promise<void> {
  const { registerIpc } = await import("./ipc.js");
  registerIpc(context);
}

const call = async (channel: string, ...args: unknown[]) =>
  getIpcHandler(channel)({ sender: mainWindowWebContents }, ...args);

describe("IPC input validation", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  describe("queue and operation channels", () => {
    it("normalizes queue control IPC ids before queue calls", async () => {
      const { context, queue } = makeValidationHarness();

      await register(context);

      await call("transfer:cancel", " transfer-1 ");
      await call("transfer:retry", " transfer-2 ");
      await call("operation:cancel", " operation-1 ");
      await call("operation:retry", " operation-2 ");

      expect(queue.cancelTransfer).toHaveBeenCalledWith("transfer-1");
      expect(queue.retryTransfer).toHaveBeenCalledWith("transfer-2");
      expect(queue.cancelOperation).toHaveBeenCalledWith("operation-1");
      expect(queue.retryOperation).toHaveBeenCalledWith("operation-2");
    });

    it("normalizes operation IPC inputs before queue calls", async () => {
      const { context, queue } = makeValidationHarness();
      const download = { connectionId: " conn ", bucket: "bucket" };
      const upload = {
        connectionId: "conn",
        bucket: "bucket",
        prefix: "",
        paths: ["/tmp/upload.txt"],
        conflictPolicy: "overwrite",
      };
      const deletePlan = { connectionId: "conn", bucket: "bucket", keys: ["a.txt"], prefixes: [] };
      const renamePlan = { items: [] };
      const tagEdit = { connectionId: "conn", bucket: "bucket", key: "a.txt", tags: {} };
      const metadataRewrite = {
        connectionId: "conn",
        bucket: "bucket",
        key: "a.txt",
        userMetadata: {},
      };

      await register(context);

      await call("operation:download", download);
      await call("operation:upload", upload);
      await call("operation:delete", deletePlan);
      await call("operation:rename", " conn ", renamePlan);
      await call("operation:tag-edit", tagEdit);
      await call("operation:metadata-rewrite", metadataRewrite);

      expect(queue.startDownload).toHaveBeenCalledWith(download);
      expect(queue.startUpload).toHaveBeenCalledWith(upload);
      expect(queue.startDelete).toHaveBeenCalledWith(deletePlan);
      expect(queue.startRename).toHaveBeenCalledWith("conn", renamePlan);
      expect(queue.startTagEdit).toHaveBeenCalledWith(tagEdit);
      expect(queue.startMetadataRewrite).toHaveBeenCalledWith(metadataRewrite);
    });

    it.each([
      ["transfer:cancel", [" "], "Transfer id must be a non-empty string"],
      ["transfer:retry", [123], "Transfer id must be a non-empty string"],
      ["operation:cancel", [{}], "Operation id must be a non-empty string"],
      ["operation:retry", [[]], "Operation id must be a non-empty string"],
      ["operation:download", [undefined], "Download operation input must be an object"],
      ["operation:upload", [undefined], "Upload operation input must be an object"],
      ["operation:delete", [[]], "Delete operation input must be an object"],
      ["operation:rename", ["conn", null], "Rename operation input must be an object"],
      ["operation:rename", [" ", {}], "Connection id must not be empty"],
      ["operation:tag-edit", [42], "Tag edit operation input must be an object"],
      ["operation:metadata-rewrite", ["bad"], "Metadata rewrite operation input must be an object"],
    ])("rejects malformed %s input before queue calls (%#)", async (channel, args, message) => {
      const { context, queue } = makeValidationHarness();

      await register(context);

      await expect(call(channel, ...args)).rejects.toThrow(message);

      expect(queue.cancelTransfer).not.toHaveBeenCalled();
      expect(queue.retryTransfer).not.toHaveBeenCalled();
      expect(queue.cancelOperation).not.toHaveBeenCalled();
      expect(queue.retryOperation).not.toHaveBeenCalled();
      expect(queue.startDownload).not.toHaveBeenCalled();
      expect(queue.startUpload).not.toHaveBeenCalled();
      expect(queue.startDelete).not.toHaveBeenCalled();
      expect(queue.startRename).not.toHaveBeenCalled();
      expect(queue.startTagEdit).not.toHaveBeenCalled();
      expect(queue.startMetadataRewrite).not.toHaveBeenCalled();
    });
  });

  describe("direct browse and inspector channels", () => {
    it("normalizes direct browse and inspector IPC scalar arguments before adapter calls", async () => {
      const { context, s3 } = makeValidationHarness();

      await register(context);

      await call("bucket:remember-region", " conn ", " bucket ", " eu-west-1 ");
      await call("bucket:delete", " conn ", " bucket ");
      await call("bucket:versioning", " conn ", " bucket ");
      await call("path:jump", " conn ", " bucket ", " report.txt ");
      await call("object:head", " conn ", " bucket ", " manifest.json ", "true");

      expect(s3.rememberBucketRegion).toHaveBeenCalledWith("conn", "bucket", "eu-west-1");
      expect(s3.deleteBucket).toHaveBeenCalledWith("conn", "bucket");
      expect(s3.bucketVersioning).toHaveBeenCalledWith("conn", "bucket");
      expect(s3.directJump).toHaveBeenCalledWith("conn", "bucket", " report.txt ");
      expect(s3.headObject).toHaveBeenCalledWith("conn", "bucket", " manifest.json ", false);
      expect(context.broadcast).toHaveBeenCalledOnce();
    });

    it.each([
      ["bucket:remember-region", ["conn", "bucket", " "], "Region must not be empty"],
      ["bucket:delete", ["conn", " "], "Bucket must not be empty"],
      ["bucket:versioning", ["conn", " "], "Bucket must not be empty"],
      ["path:jump", ["conn", "bucket", 123], "Path must be a string"],
      ["object:head", ["conn", "bucket", 123, true], "Object key must be a string"],
    ])(
      "rejects malformed %s arguments before adapter calls (%#)",
      async (channel, args, message) => {
        const { context, s3 } = makeValidationHarness();

        await register(context);

        await expect(call(channel, ...args)).rejects.toThrow(message);

        expect(s3.rememberBucketRegion).not.toHaveBeenCalled();
        expect(s3.deleteBucket).not.toHaveBeenCalled();
        expect(s3.bucketVersioning).not.toHaveBeenCalled();
        expect(s3.directJump).not.toHaveBeenCalled();
        expect(s3.headObject).not.toHaveBeenCalled();
        expect(context.broadcast).not.toHaveBeenCalled();
      },
    );
  });

  describe("state store channels", () => {
    it("normalizes state IPC inputs before state store calls", async () => {
      const { context, stateStore } = makeValidationHarness();

      await register(context);

      await call("state:update-tab", {
        id: " tab-1 ",
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: " logs/ ",
        filterText: " json ",
        selectedKeys: [" key "],
        selectedRowIds: ["object: key "],
        loaded: true,
        sort: { column: "name", direction: "desc", complete: true },
        historyBack: [{ connectionId: " conn ", bucket: " bucket ", prefix: " old/ " }],
        historyForward: [{ prefix: " next/ " }],
      });
      await call("state:close-tab", " tab-1 ");
      await call("state:set-layout", {
        inspectorOpen: false,
        transferDrawerOpen: true,
        diagnosticsOpen: true,
      });

      expect(stateStore.updateTab).toHaveBeenCalledWith({
        id: "tab-1",
        connectionId: "conn",
        bucket: "bucket",
        prefix: " logs/ ",
        filterText: " json ",
        selectedKeys: [" key "],
        selectedRowIds: ["object: key "],
        loaded: true,
        sort: { column: "name", direction: "desc", complete: true },
        historyBack: [{ connectionId: "conn", bucket: "bucket", prefix: " old/ " }],
        historyForward: [{ prefix: " next/ " }],
      });
      expect(stateStore.closeTab).toHaveBeenCalledWith("tab-1");
      expect(stateStore.setLayout).toHaveBeenCalledWith({
        inspectorOpen: false,
        transferDrawerOpen: true,
        diagnosticsOpen: true,
      });
      expect(context.broadcast).toHaveBeenCalledTimes(3);
    });

    it.each([
      ["state:update-tab", undefined, "State tab input must be an object"],
      ["state:update-tab", { ...validTabInput, id: " " }, "Tab id must be a non-empty string"],
      ["state:update-tab", { ...validTabInput, prefix: 123 }, "Tab prefix must be a string"],
      [
        "state:update-tab",
        { ...validTabInput, filterText: 123 },
        "Tab filter text must be a string",
      ],
      [
        "state:update-tab",
        { ...validTabInput, selectedKeys: "key" },
        "Selected keys must be an array",
      ],
      [
        "state:update-tab",
        { ...validTabInput, selectedKeys: [123] },
        "Selected keys entries must be strings",
      ],
      [
        "state:update-tab",
        { ...validTabInput, selectedRowIds: "row" },
        "Selected row ids must be an array",
      ],
      [
        "state:update-tab",
        { ...validTabInput, selectedRowIds: [123] },
        "Selected row ids entries must be strings",
      ],
      ["state:update-tab", { ...validTabInput, sort: [] }, "Sort state must be an object"],
      [
        "state:update-tab",
        { ...validTabInput, sort: { column: "owner", direction: "asc", complete: true } },
        "Sort column is not supported",
      ],
      [
        "state:update-tab",
        { ...validTabInput, sort: { column: "name", direction: "sideways", complete: true } },
        "Sort direction is not supported",
      ],
      [
        "state:update-tab",
        { ...validTabInput, sort: { column: "name", direction: "asc", complete: "true" } },
        "Sort complete state must be a boolean",
      ],
      [
        "state:update-tab",
        { ...validTabInput, historyBack: {} },
        "Navigation history must be an array",
      ],
      [
        "state:update-tab",
        { ...validTabInput, historyForward: [123] },
        "Navigation history entries must be objects",
      ],
      ["state:close-tab", {}, "Tab id must be a non-empty string"],
      ["state:set-layout", [], "State layout input must be an object"],
      [
        "state:set-layout",
        { inspectorOpen: true, transferDrawerOpen: true, diagnosticsOpen: "false" },
        "Diagnostics open state must be a boolean",
      ],
    ])(
      "rejects malformed %s input before state store calls (%#)",
      async (channel, input, message) => {
        const { context, stateStore } = makeValidationHarness();

        await register(context);

        await expect(call(channel, input)).rejects.toThrow(message);

        expect(stateStore.updateTab).not.toHaveBeenCalled();
        expect(stateStore.closeTab).not.toHaveBeenCalled();
        expect(stateStore.setLayout).not.toHaveBeenCalled();
        expect(context.broadcast).not.toHaveBeenCalled();
      },
    );
  });

  describe("config preference channels", () => {
    it("normalizes config preference IPC inputs before store calls", async () => {
      const { configStore, context, logger } = makeValidationHarness();

      await register(context);

      await call("config:set-download-preferences", "/tmp/downloads", true);
      await call("config:set-download-preferences", "", false);
      await call("config:set-download-preferences", undefined, false);
      await call("config:set-row-soft-ceiling", 500_000.8);
      await call("config:set-verbose-logging", false);

      expect(configStore.setDefaultDownloadDirectory).toHaveBeenNthCalledWith(
        1,
        "/tmp/downloads",
        true,
      );
      expect(configStore.setDefaultDownloadDirectory).toHaveBeenNthCalledWith(2, undefined, false);
      expect(configStore.setDefaultDownloadDirectory).toHaveBeenNthCalledWith(3, undefined, false);
      expect(configStore.setRowSoftCeiling).toHaveBeenCalledWith(500_000);
      expect(configStore.setVerboseLogging).toHaveBeenCalledWith(false);
      expect(logger.setVerbose).toHaveBeenCalledWith(false);
      expect(context.broadcast).toHaveBeenCalledTimes(5);
    });

    it.each([
      ["config:set-download-preferences", [123, true], "Download directory must be a string"],
      [
        "config:set-download-preferences",
        ["/tmp/downloads", "true"],
        "Download always-ask preference must be a boolean",
      ],
      ["config:set-row-soft-ceiling", [0], "Row soft ceiling must be a positive finite number"],
      ["config:set-verbose-logging", ["true"], "Verbose logging preference must be a boolean"],
    ])("rejects malformed %s input before store calls (%#)", async (channel, args, message) => {
      const { configStore, context, logger } = makeValidationHarness();

      await register(context);

      await expect(call(channel, ...args)).rejects.toThrow(message);

      expect(configStore.setDefaultDownloadDirectory).not.toHaveBeenCalled();
      expect(configStore.setRowSoftCeiling).not.toHaveBeenCalled();
      expect(configStore.setVerboseLogging).not.toHaveBeenCalled();
      expect(logger.setVerbose).not.toHaveBeenCalled();
      expect(context.broadcast).not.toHaveBeenCalled();
    });
  });

  describe("platform channels", () => {
    it("coerces optional dialog paths and rejects malformed platform paths", async () => {
      const { context } = makeValidationHarness();
      electronMock.dialog.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      electronMock.dialog.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });

      await register(context);

      await expect(call("platform:choose-directory", 42)).resolves.toBe("/tmp/downloads");
      await expect(call("platform:choose-save-path", " ")).resolves.toBe(
        "/tmp/downloads/report.txt",
      );
      expect(electronMock.dialog.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: undefined,
        properties: ["openDirectory", "createDirectory"],
      });
      expect(electronMock.dialog.showSaveDialog).toHaveBeenCalledWith({ defaultPath: undefined });

      await expect(call("platform:path-exists", 123)).rejects.toThrow(
        "Local path must be a non-empty string",
      );
      await expect(call("platform:reveal", "")).rejects.toThrow(
        "Local path must be a non-empty string",
      );
      await expect(call("platform:open", {})).rejects.toThrow(
        "Local path must be a non-empty string",
      );
      expect(electronMock.shell.showItemInFolder).not.toHaveBeenCalled();
      expect(electronMock.shell.openPath).not.toHaveBeenCalled();
    });

    it("refuses platform requests that did not come from the main window", async () => {
      const { context } = makeValidationHarness();
      const foreign = Symbol("some-other-web-contents");

      await register(context);

      const fromForeignSender = async (channel: string, ...args: unknown[]) =>
        getIpcHandler(channel)({ sender: foreign }, ...args);

      for (const channel of [
        "platform:choose-directory",
        "platform:choose-save-path",
        "platform:choose-upload-paths",
        "platform:path-exists",
        "platform:reveal",
        "platform:open",
      ]) {
        await expect(fromForeignSender(channel, "/tmp/downloads")).rejects.toThrow(
          "Platform requests are only accepted from the main window",
        );
      }

      expect(electronMock.dialog.showOpenDialog).not.toHaveBeenCalled();
      expect(electronMock.dialog.showSaveDialog).not.toHaveBeenCalled();
      expect(electronMock.shell.showItemInFolder).not.toHaveBeenCalled();
      expect(electronMock.shell.openPath).not.toHaveBeenCalled();
    });
  });
});
