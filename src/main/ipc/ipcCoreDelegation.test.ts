import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BrowseTabState } from "../../shared/types.js";
import { setupCoreDelegationHarness } from "./ipcCoreDelegationTestHarness.js";
import { electronMock, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC core delegation registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("delegates snapshot, provider, capability, connection, and import handlers", async () => {
    const harness = await setupCoreDelegationHarness();

    await expect(harness.call("snapshot")).resolves.toMatchObject({
      config: harness.configStore.snapshot,
      state: harness.state,
    });
    await expect(harness.call("providers")).resolves.toBeInstanceOf(Array);
    await harness.call("capabilities");
    expect(harness.context.refreshCapabilities).toHaveBeenCalledOnce();
    expect(harness.context.capabilities).toHaveBeenCalledOnce();
    await harness.call("connection:create", {
      displayName: "New",
      provider: "custom",
      endpoint: "https://s3.example.test",
      region: "us-east-1",
      addressing: "path",
      pinnedBuckets: [],
      secret: harness.inputSecret,
    });
    await harness.call("connection:update", {
      id: harness.connectionId,
      secret: harness.inputSecret,
    });
    await harness.call("connection:remove", harness.connectionId);
    await expect(harness.call("import:candidates")).resolves.toHaveLength(1);
    await harness.call("import:connection", "import-1");

    expect(harness.secretStore.saveSecret).toHaveBeenCalled();
    expect(harness.secretStore.deleteSecret).toHaveBeenCalledWith(harness.connection);
    expect(harness.s3.invalidateClientCache).toHaveBeenCalledTimes(4);
    expect(harness.s3.invalidateClientCache).toHaveBeenNthCalledWith(1, harness.connectionId);
    expect(harness.s3.invalidateClientCache).toHaveBeenNthCalledWith(2, harness.connectionId);
    expect(harness.s3.invalidateClientCache).toHaveBeenNthCalledWith(3, harness.connectionId);
    expect(harness.s3.invalidateClientCache).toHaveBeenNthCalledWith(4, harness.connectionId);
  });

  it("delegates S3 browser and operation queue handlers", async () => {
    const harness = await setupCoreDelegationHarness();

    await harness.call("connection:test", harness.connectionId);
    await harness.call("bucket:list", harness.connectionId);
    await harness.call("bucket:delete", harness.connectionId, "bucket");
    await harness.call("bucket:remember-region", harness.connectionId, "bucket", "eu-west-1");
    await harness.call("bucket:versioning", harness.connectionId, "bucket");
    await harness.call("prefix:list", {
      connectionId: harness.connectionId,
      bucket: "bucket",
      prefix: "",
    });
    await harness.call("path:jump", harness.connectionId, "bucket", "logs/");
    await harness.call("object:head", harness.connectionId, "bucket", "manifest.json", true);
    await harness.call("object:create", {
      connectionId: harness.connectionId,
      bucket: "bucket",
      prefix: "",
      name: "notes.txt",
      kind: "text-file",
      conflictPolicy: "cancel",
    });
    await harness.call("object:preview", {
      connectionId: harness.connectionId,
      bucket: "bucket",
      key: "manifest.json",
    });
    await harness.call("operation:download", {
      connectionId: harness.connectionId,
      bucket: "bucket",
    });
    await harness.call("operation:upload", {
      connectionId: harness.connectionId,
      bucket: "bucket",
      prefix: "",
      paths: ["/tmp/upload.txt"],
      conflictPolicy: "overwrite",
    });
    await harness.call("operation:delete", {
      connectionId: harness.connectionId,
      bucket: "bucket",
      keys: [],
      prefixes: [],
    });
    await harness.call("operation:rename", harness.connectionId, { items: [] });
    await harness.call("operation:tag-edit", {
      connectionId: harness.connectionId,
      bucket: "bucket",
      key: "key",
      tags: {},
    });
    await harness.call("operation:metadata-rewrite", {
      connectionId: harness.connectionId,
      bucket: "bucket",
      key: "key",
      userMetadata: {},
    });
    await harness.call("transfer:cancel", harness.transferId);
    await harness.call("transfer:retry", harness.transferId);
    await harness.call("operation:cancel", "op");

    expect(harness.s3.testConnection).toHaveBeenCalledWith(harness.connectionId);
    expect(harness.s3.listBuckets).toHaveBeenCalledWith(harness.connectionId);
    expect(harness.s3.presign).not.toHaveBeenCalled();
    expect(harness.s3.createObject).toHaveBeenCalledWith({
      connectionId: harness.connectionId,
      bucket: "bucket",
      prefix: "",
      name: "notes.txt",
      kind: "text-file",
      conflictPolicy: "cancel",
    });
    expect(harness.queue.startDownload).toHaveBeenCalled();
    expect(harness.queue.startUpload).toHaveBeenCalled();
    expect(harness.queue.startDelete).toHaveBeenCalled();
    expect(harness.queue.startRename).toHaveBeenCalled();
    expect(harness.queue.startTagEdit).toHaveBeenCalled();
    expect(harness.queue.startMetadataRewrite).toHaveBeenCalled();
    expect(harness.queue.cancelTransfer).toHaveBeenCalledWith(harness.transferId);
    expect(harness.queue.retryTransfer).toHaveBeenCalledWith(harness.transferId);
    expect(harness.queue.cancelOperation).toHaveBeenCalledWith("op");
  });

  it("delegates config, platform, and state handlers", async () => {
    const harness = await setupCoreDelegationHarness();

    await harness.call("config:set-download-preferences", "/tmp/downloads", false);
    await harness.call("config:set-row-soft-ceiling", 500_000);
    await harness.call("config:set-verbose-logging", true);
    await expect(harness.call("platform:choose-directory", "/tmp")).resolves.toBe("/tmp/downloads");
    await expect(harness.call("platform:choose-save-path", "/tmp/manifest.json")).resolves.toBe(
      "/tmp/downloads/manifest.json",
    );
    await expect(harness.call("platform:choose-directory")).resolves.toBe(
      "/tmp/downloads-fallback",
    );
    await expect(harness.call("platform:choose-save-path")).resolves.toBe(
      "/tmp/downloads-fallback/manifest.json",
    );
    await expect(harness.call("platform:choose-upload-paths")).resolves.toEqual([
      { path: "/tmp/upload-a.txt", kind: "file" },
      { path: "/tmp/upload-folder", kind: "directory" },
    ]);
    await expect(harness.call("platform:path-exists", "/tmp")).resolves.toBe(true);
    await expect(
      harness.call("platform:path-exists", "/tmp/bucky-ipc-definitely-missing"),
    ).resolves.toBe(false);
    await harness.call("platform:reveal", "/tmp/downloads/manifest.json");
    await harness.call("platform:open", "/tmp/downloads/manifest.json");

    expect(electronMock.dialog.showOpenDialog).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ defaultPath: undefined }),
    );
    expect(electronMock.dialog.showOpenDialog).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ properties: ["openFile", "openDirectory", "multiSelections"] }),
    );
    expect(electronMock.dialog.showSaveDialog).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ defaultPath: undefined }),
    );
    await harness.call("state:update-tab", harness.state.tabs[0] as BrowseTabState);
    await harness.call("state:close-tab", harness.tabId);
    await harness.call("state:set-layout", harness.state.layout);

    expect(harness.configStore.setVerboseLogging).toHaveBeenCalledWith(true);
    expect(harness.logger.setVerbose).toHaveBeenCalledWith(true);
    expect(harness.stateStore.updateTab).toHaveBeenCalledWith(harness.state.tabs[0]);
    expect(harness.stateStore.closeTab).toHaveBeenCalledWith(harness.tabId);
    expect(harness.stateStore.setLayout).toHaveBeenCalledWith(harness.state.layout);
    expect(electronMock.shell.showItemInFolder).toHaveBeenCalledWith(
      "/tmp/downloads/manifest.json",
    );
    expect(electronMock.shell.openPath).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
  });
});
