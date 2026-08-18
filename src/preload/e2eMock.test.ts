import { describe, expect, it, vi } from "vitest";
import { createE2eMockApi } from "./e2eMock.js";
import type { OperationReport } from "../shared/types.js";

describe("E2E preload mock", () => {
  it("can hold the initial snapshot until deterministic boot coverage releases it", async () => {
    let releaseSnapshot: (() => void) | undefined;
    const snapshotReady = new Promise<void>((resolve) => {
      releaseSnapshot = resolve;
    });
    const api = createE2eMockApi(snapshotReady);
    const snapshotRequest = api.snapshot();
    let resolved = false;
    void snapshotRequest.then(() => {
      resolved = true;
    });

    await Promise.resolve();
    expect(resolved).toBe(false);

    releaseSnapshot?.();
    await expect(snapshotRequest).resolves.toMatchObject({
      config: expect.any(Object),
      state: expect.any(Object),
    });
  });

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

  it("returns deterministic shell, object, and operation data", async () => {
    const api = createE2eMockApi();
    const snapshot = await api.snapshot();
    const connection = snapshot.config.connections[0];
    const activeTab = snapshot.state.tabs[0];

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

    await expect(
      api.createObject({
        connectionId: connection.id,
        bucket: "example-backups",
        prefix: "",
        name: "notes",
        kind: "folder",
        conflictPolicy: "cancel",
      }),
    ).resolves.toMatchObject({ key: "notes/", type: "prefix", size: 0 });
    await expect(
      api.createObject({
        connectionId: connection.id,
        bucket: "example-backups",
        prefix: "",
        name: "notes",
        kind: "folder",
        conflictPolicy: "cancel",
      }),
    ).rejects.toMatchObject({
      category: "precondition-failed",
      title: "Name already exists",
    });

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
  });

  it("can return a large deterministic object listing for virtual-scroll e2e coverage", async () => {
    const previousLargeListFlag = process.env.BUCKY_E2E_LARGE_LIST;
    process.env.BUCKY_E2E_LARGE_LIST = "1";
    try {
      const api = createE2eMockApi();
      const result = await api.listPrefix({
        bucket: "example-backups",
        prefix: "",
      } as Parameters<typeof api.listPrefix>[0]);

      expect(result.loadedCount).toBe(2_000);
      expect(result.rows).toHaveLength(2_000);
      expect(result.rows[0]).toMatchObject({
        id: "object:large/object-0001.json",
        displayName: "object-0001.json",
      });
      expect(result.rows.at(-1)).toMatchObject({
        id: "object:large/object-2000.json",
        displayName: "object-2000.json",
      });
    } finally {
      if (previousLargeListFlag === undefined) {
        delete process.env.BUCKY_E2E_LARGE_LIST;
      } else {
        process.env.BUCKY_E2E_LARGE_LIST = previousLargeListFlag;
      }
    }
  });

  it("can expose a deterministic first-run shell for Electron coverage", async () => {
    const previousEmptyShellFlag = process.env.BUCKY_E2E_EMPTY_SHELL;
    process.env.BUCKY_E2E_EMPTY_SHELL = "1";
    try {
      const api = createE2eMockApi();
      const snapshot = await api.snapshot();

      expect(snapshot.config.connections).toEqual([]);
      expect(snapshot.state.tabs).toHaveLength(1);
      expect(snapshot.state.tabs[0]).not.toHaveProperty("connectionId");
      expect(snapshot.state.tabs[0]).not.toHaveProperty("bucket");
    } finally {
      if (previousEmptyShellFlag === undefined) {
        delete process.env.BUCKY_E2E_EMPTY_SHELL;
      } else {
        process.env.BUCKY_E2E_EMPTY_SHELL = previousEmptyShellFlag;
      }
    }
  });
});
