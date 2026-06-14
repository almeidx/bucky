import { describe, expect, it, vi } from "vitest";
import { createE2eMockApi } from "./e2eMock.js";
import type { OperationReport, RendererSnapshot, TabId, TransferItem } from "../shared/types.js";

describe("E2E preload mock", () => {
  it("emits live operation reports and honors listener unsubscription", async () => {
    const api = createE2eMockApi();
    const callback = vi.fn<(items: OperationReport[]) => void>();

    const unsubscribe = api.onReportsChanged(callback);
    const report = await api.startDownload({} as Parameters<typeof api.startDownload>[0]);
    unsubscribe();
    await api.startDelete({} as Parameters<typeof api.startDelete>[0]);

    expect(callback).toHaveBeenCalledTimes(2);
    expect(callback).toHaveBeenNthCalledWith(1, []);
    expect(callback).toHaveBeenNthCalledWith(2, [report]);

    const emittedReports = callback.mock.calls[1]?.[0] as OperationReport[] | undefined;
    expect(emittedReports?.[0]).toMatchObject({
      kind: "download",
      status: "queued",
      summary: "Download queued.",
    });
  });

  it("returns deterministic shell data and updates mock preferences and tabs", async () => {
    const api = createE2eMockApi();
    const snapshot = await api.snapshot();
    const connection = snapshot.config.connections[0];
    const activeTab = snapshot.state.tabs[0];
    const transferCallback = vi.fn<(items: TransferItem[]) => void>();
    const snapshotCallback = vi.fn<(next: typeof snapshot) => void>();

    if (!connection || !activeTab) {
      throw new Error("E2E mock should include a default connection and tab.");
    }

    expect(await api.providers()).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "aws-s3" })]),
    );
    expect(await api.capabilities()).toEqual(snapshot.capabilities);
    expect(snapshot.diagnostics[0]).toMatchObject({
      operation: "list-prefix",
      endpoint: "https://s3.amazonaws.com",
      region: "us-east-1",
      httpStatus: 403,
      providerRequestId: "REQ-E2E-LIST",
      retryCount: 1,
      durationMs: 18,
      raw: expect.stringContaining("[REDACTED]"),
    });
    expect(await api.importCandidates()).toEqual([]);
    expect(await api.importConnection("aws:default", false)).toEqual(snapshot);
    expect(await api.testConnection(connection.id)).toMatchObject({ ok: true });
    expect(await api.bucketVersioning(connection.id, activeTab.bucket ?? "")).toBeUndefined();
    await expect(api.deleteBucket(connection.id, activeTab.bucket ?? "")).resolves.toBeUndefined();
    await expect(
      api.cancelListPrefixRequest("list-e2e" as Parameters<typeof api.cancelListPrefixRequest>[0]),
    ).resolves.toBeUndefined();
    await expect(
      api.cancelPreviewRequest("preview-e2e" as Parameters<typeof api.cancelPreviewRequest>[0]),
    ).resolves.toBeUndefined();
    await expect(
      api.cancelTransfer("transfer-e2e" as Parameters<typeof api.cancelTransfer>[0]),
    ).resolves.toBeUndefined();
    await expect(
      api.cancelOperation("operation-e2e" as Parameters<typeof api.cancelOperation>[0]),
    ).resolves.toBeUndefined();

    const buckets = await api.listBuckets(connection.id);
    expect(buckets.map((bucket) => bucket.name)).toContain("example-backups");

    const rememberedRegion = await api.rememberBucketRegion(
      connection.id,
      "example-backups",
      "eu-west-1",
    );
    expect(rememberedRegion.config.connections[0]?.bucketRegions["example-backups"]).toBe(
      "eu-west-1",
    );

    const prefix = await api.listPrefix({
      bucket: "example-backups",
      prefix: "",
    } as Parameters<typeof api.listPrefix>[0]);
    expect(prefix.loadedCount).toBe(5);
    expect(prefix.rows.map((row) => row.displayName)).toContain("manifest.json");

    expect(await api.directJump(connection.id, "example-backups", "manifest.json")).toMatchObject({
      bucket: "example-backups",
      selectedKey: "manifest.json",
    });
    expect(
      await api.headObject(connection.id, "example-backups", "manifest.json", true),
    ).toMatchObject({
      s3Uri: "s3://example-backups/manifest.json",
      tags: { env: "prod", team: "platform" },
    });
    expect(
      await api.preview({
        connectionId: connection.id,
        bucket: "example-backups",
        key: "manifest.json",
      } as Parameters<typeof api.preview>[0]),
    ).toMatchObject({ kind: "json", title: "manifest.json" });
    expect(await api.presign({} as Parameters<typeof api.presign>[0])).toMatchObject({
      expiresInSeconds: 900,
    });

    await expect(
      api.startUpload({} as Parameters<typeof api.startUpload>[0]),
    ).resolves.toMatchObject({ kind: "upload", summary: "Upload queued." });
    await expect(
      api.startRename(connection.id, {} as Parameters<typeof api.startRename>[1]),
    ).resolves.toMatchObject({ kind: "rename", summary: "Rename queued." });
    await expect(
      api.startRename(connection.id, { operation: "copy" } as Parameters<
        typeof api.startRename
      >[1]),
    ).resolves.toMatchObject({ kind: "copy", summary: "Copy queued." });
    await expect(
      api.startTagEdit({} as Parameters<typeof api.startTagEdit>[0]),
    ).resolves.toMatchObject({ kind: "tag-edit", summary: "Tag update queued." });
    await expect(
      api.startMetadataRewrite({} as Parameters<typeof api.startMetadataRewrite>[0]),
    ).resolves.toMatchObject({
      kind: "metadata-rewrite",
      summary: "Metadata rewrite queued.",
    });
    await expect(
      api.retryTransfer("transfer-e2e" as Parameters<typeof api.retryTransfer>[0]),
    ).resolves.toMatchObject({ kind: "download", summary: "Retry queued." });
    await expect(
      api.retryOperation("operation-e2e" as Parameters<typeof api.retryOperation>[0]),
    ).resolves.toMatchObject({ kind: "rename", summary: "Retry queued." });

    expect(await api.setDownloadPreferences("/tmp/bucky-e2e-downloads", true)).toMatchObject({
      config: {
        defaultDownloadDirectory: "/tmp/bucky-e2e-downloads",
        alwaysAskDownloadDirectory: true,
      },
    });
    expect(await api.setRowSoftCeiling(500_000)).toMatchObject({
      config: { rowSoftCeiling: 500_000 },
    });
    expect(await api.setVerboseLogging(true)).toMatchObject({
      config: { verboseLogging: true },
    });
    expect(await api.chooseDirectory("/tmp")).toBe("/tmp/bucky-e2e-downloads");
    expect(await api.chooseSavePath("/tmp/manifest.json")).toBe(
      "/tmp/bucky-e2e-downloads/manifest.json",
    );
    expect(await api.chooseUploadPaths()).toEqual([
      "/tmp/bucky-e2e-uploads/manifest.json",
      "/tmp/bucky-e2e-uploads/site",
    ]);
    const droppedFolder = new File([], "dropped-folder");
    const droppedFolderItem = {
      kind: "file",
      getAsFile: () => droppedFolder,
    } as unknown as DataTransferItem;
    const emptyFolderItem = {
      kind: "file",
      getAsFile: () => null,
    } as unknown as DataTransferItem;
    const textItem = {
      kind: "string",
      getAsFile: () => new File(["ignored"], "ignored.txt"),
    } as unknown as DataTransferItem;
    await expect(
      api.droppedFilePaths(
        [new File(["x"], "dropped.txt")],
        [droppedFolderItem, emptyFolderItem, textItem],
      ),
    ).resolves.toEqual(["dropped.txt", "dropped-folder"]);
    expect(await api.localPathExists("/tmp/manifest.json")).toBe(false);
    await expect(api.revealPath("/tmp/manifest.json")).resolves.toBeUndefined();
    await expect(api.openPath("/tmp/manifest.json")).resolves.toBeUndefined();

    const extraTab = { ...activeTab, id: "tab_extra" as TabId, prefix: "logs/" };
    expect(await api.updateTab(extraTab)).toMatchObject({
      activeTabId: extraTab.id,
    });
    expect(await api.updateTab({ ...extraTab, prefix: "configs/" })).toMatchObject({
      activeTabId: extraTab.id,
    });
    expect(await api.closeTab(extraTab.id)).toMatchObject({
      activeTabId: activeTab.id,
    });
    expect(await api.closeTab(activeTab.id)).toMatchObject({
      activeTabId: activeTab.id,
    });
    expect(
      await api.setLayout({
        inspectorOpen: false,
        transferDrawerOpen: false,
        diagnosticsOpen: true,
      }),
    ).toMatchObject({
      layout: {
        inspectorOpen: false,
        transferDrawerOpen: false,
        diagnosticsOpen: true,
      },
    });

    const unsubscribeTransfers = api.onTransfersChanged(transferCallback);
    unsubscribeTransfers();
    expect(transferCallback).toHaveBeenCalledWith([]);

    const unsubscribeSnapshot = api.onSnapshotChanged(snapshotCallback);
    const unsubscribeNativeMenu = api.onNativeMenuCommand(vi.fn());
    await api.setVerboseLogging(false);
    await api.setLayout({
      inspectorOpen: true,
      transferDrawerOpen: true,
      diagnosticsOpen: false,
    });
    unsubscribeSnapshot();
    unsubscribeNativeMenu();
    await api.setRowSoftCeiling(750_000);

    expect(snapshotCallback).toHaveBeenCalledTimes(2);
    expect(snapshotCallback).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ config: expect.objectContaining({ verboseLogging: false }) }),
    );
    expect(snapshotCallback).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        state: expect.objectContaining({
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
        }),
      }),
    );
  });

  it("keeps the active tab when closing a different tab", async () => {
    const api = createE2eMockApi();
    const snapshot = await api.snapshot();
    const initialTab = snapshot.state.tabs[0];

    if (!initialTab) {
      throw new Error("E2E mock should include a default tab.");
    }

    const activeTab = {
      ...initialTab,
      id: "tab_secondary" as TabId,
      prefix: "configs/",
    };
    await api.updateTab(activeTab);

    const state = await api.closeTab(initialTab.id);

    expect(state.activeTabId).toBe(activeTab.id);
    expect(state.tabs).toEqual([activeTab]);
    await expect(api.snapshot()).resolves.toMatchObject({
      state: {
        activeTabId: activeTab.id,
        tabs: [activeTab],
      },
    });
  });

  it("updates deterministic connection snapshots without exposing secrets", async () => {
    const api = createE2eMockApi();
    const snapshotCallback = vi.fn<(next: RendererSnapshot) => void>();
    const unsubscribe = api.onSnapshotChanged(snapshotCallback);

    const created = await api.createConnection({
      displayName: "Archive account",
      provider: "minio",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      pinnedBuckets: [" reports ", "reports", "logs"],
      secret: {
        accessKeyId: "AKIAE2ETEST",
        secretAccessKey: "secret",
      },
    });
    const createdConnection = created.config.connections.at(-1);

    if (!createdConnection) {
      throw new Error("E2E mock should append created connections.");
    }

    expect(createdConnection).toMatchObject({
      id: "conn_e2e_2",
      displayName: "Archive account",
      provider: "minio",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA...TEST",
      acceptedHttpWarning: true,
      pinnedBuckets: ["reports", "logs"],
      status: "unverified",
      secretStorage: "keyring",
    });
    expect(createdConnection).not.toHaveProperty("plaintextSecret");

    const updated = await api.updateConnection({
      id: createdConnection.id,
      displayName: "Archive account updated",
      provider: "cloudflare-r2",
      endpoint: "https://account.example.com",
      region: "eu-west-1",
      addressing: "virtual",
      skipTlsVerify: true,
      acceptedHttpWarning: false,
      pinnedBuckets: ["logs"],
      customCaBundlePath: "/tmp/bucky-ca.pem",
      secret: {
        accessKeyId: "UPDATEDKEY9999",
        secretAccessKey: "rotated",
      },
    });
    const updatedConnection = updated.config.connections.find(
      (connection) => connection.id === createdConnection.id,
    );

    expect(updatedConnection).toMatchObject({
      displayName: "Archive account updated",
      provider: "cloudflare-r2",
      endpoint: "https://account.example.com",
      region: "eu-west-1",
      addressing: "virtual",
      maskedAccessKeyId: "UPDA...9999",
      skipTlsVerify: true,
      acceptedHttpWarning: false,
      customCaBundlePath: "/tmp/bucky-ca.pem",
      pinnedBuckets: ["logs"],
    });

    const cleared = await api.updateConnection({
      id: createdConnection.id,
      customCaBundlePath: undefined,
    });
    expect(
      cleared.config.connections.find((connection) => connection.id === createdConnection.id)
        ?.customCaBundlePath,
    ).toBeUndefined();

    const removed = await api.removeConnection(createdConnection.id);
    expect(removed.config.connections.map((connection) => connection.id)).not.toContain(
      createdConnection.id,
    );

    await expect(
      api.updateConnection({
        id: "conn_missing" as Parameters<typeof api.updateConnection>[0]["id"],
        displayName: "Missing",
      }),
    ).rejects.toThrow("Connection not found.");
    unsubscribe();

    expect(snapshotCallback).toHaveBeenCalledTimes(4);
    expect(snapshotCallback).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        config: expect.objectContaining({
          connections: expect.arrayContaining([
            expect.objectContaining({ id: createdConnection.id }),
          ]),
        }),
      }),
    );
    expect(snapshotCallback).toHaveBeenLastCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          connections: expect.not.arrayContaining([
            expect.objectContaining({ id: createdConnection.id }),
          ]),
        }),
      }),
    );
  });

  it("normalizes fallback connection inputs in the deterministic mock", async () => {
    const api = createE2eMockApi();
    const created = await api.createConnection({
      displayName: " ",
      provider: "unknown-provider",
      endpoint: 42,
      region: "",
      addressing: "virtual",
      skipTlsVerify: "yes",
      acceptedHttpWarning: "yes",
      pinnedBuckets: "logs",
      secret: undefined,
    } as unknown as Parameters<typeof api.createConnection>[0]);
    const createdConnection = created.config.connections.at(-1);

    if (!createdConnection) {
      throw new Error("E2E mock should append fallback-normalized connections.");
    }

    expect(createdConnection).toMatchObject({
      displayName: "Untitled connection",
      provider: "custom",
      endpoint: "",
      region: "us-east-1",
      addressing: "virtual",
      maskedAccessKeyId: "",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
    });

    const remembered = await api.rememberBucketRegion(createdConnection.id, "logs", "us-west-2");
    expect(remembered.config.connections[0]?.bucketRegions.logs).toBeUndefined();
    expect(
      remembered.config.connections.find((connection) => connection.id === createdConnection.id)
        ?.bucketRegions.logs,
    ).toBe("us-west-2");

    const updated = await api.updateConnection({
      id: createdConnection.id,
      displayName: 7,
      provider: "unknown-provider",
      endpoint: 10,
      region: "",
      addressing: "invalid",
      pinnedBuckets: [" logs ", 7, "", "logs"],
      secret: {
        accessKeyId: " ",
        secretAccessKey: "rotated",
      },
    } as unknown as Parameters<typeof api.updateConnection>[0]);
    expect(updated.config.connections.at(-1)).toMatchObject({
      displayName: "Untitled connection",
      provider: "custom",
      endpoint: "",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "",
      pinnedBuckets: ["logs"],
    });
  });
});
