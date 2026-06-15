/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRESIGN_SECONDS,
  MAX_SIGV4_PRESIGN_SECONDS,
  NORMALIZED_IPC_ERROR_PREFIX,
} from "../shared/constants.js";
import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  NormalizedError,
  PresignRequest,
  TabId,
  TransferId,
} from "../shared/types.js";
import type { IpcContext } from "./ipc.js";

const electronMock = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  clipboard: {
    writeText: vi.fn(),
  },
  ipcMain: {
    handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
      electronMock.handlers.set(channel, handler);
    }),
  },
  shell: {
    showItemInFolder: vi.fn(),
    openPath: vi.fn(),
  },
  dialog: {
    showOpenDialog: vi.fn(),
    showSaveDialog: vi.fn(),
  },
}));

const importersMock = vi.hoisted(() => ({
  discoverImportCandidates: vi.fn(),
  loadImportMaterial: vi.fn(),
}));

vi.mock("electron", () => ({
  clipboard: electronMock.clipboard,
  dialog: electronMock.dialog,
  ipcMain: electronMock.ipcMain,
  shell: electronMock.shell,
}));

vi.mock("./importers.js", () => ({
  discoverImportCandidates: importersMock.discoverImportCandidates,
  loadImportMaterial: importersMock.loadImportMaterial,
}));

describe("IPC registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    electronMock.handlers.clear();
    electronMock.clipboard.writeText.mockReset();
    electronMock.ipcMain.handle.mockClear();
    electronMock.dialog.showOpenDialog.mockReset();
    electronMock.shell.openPath.mockReset();
    electronMock.shell.showItemInFolder.mockReset();
    importersMock.discoverImportCandidates.mockReset();
    importersMock.loadImportMaterial.mockReset();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("generates presigned URLs without implicitly copying them to the clipboard", async () => {
    const { registerIpc } = await import("./ipc.js");
    const presign = vi.fn(async () => ({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    }));
    const context = {
      s3: { presign },
    } as unknown as IpcContext;
    const request: PresignRequest = {
      connectionId: "conn" as PresignRequest["connectionId"],
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: 900,
    };

    registerIpc(context);
    const handler = electronMock.handlers.get("object:presign");
    const result = await handler?.({}, request);

    expect(result).toEqual({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    });
    expect(presign).toHaveBeenCalledWith(request);
    expect(electronMock.clipboard.writeText).not.toHaveBeenCalled();
  });

  it("normalizes presign IPC requests before adapter signing", async () => {
    const { registerIpc } = await import("./ipc.js");
    const presign = vi.fn(async () => ({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    }));
    const context = {
      s3: { presign },
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = electronMock.handlers.get("object:presign");
    if (!handler) {
      throw new Error("Presign IPC handler was not registered.");
    }

    await handler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        key: " manifest.json ",
        expiresInSeconds: "900",
        filename: 123,
      },
    );
    await handler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        key: " manifest.json ",
        expiresInSeconds: 900,
        filename: 'report "final".json',
      },
    );
    await handler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        key: "manifest.json",
        expiresInSeconds: MAX_SIGV4_PRESIGN_SECONDS + 120,
      },
    );
    await handler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        key: "manifest.json",
        expiresInSeconds: Number.NaN,
      },
    );

    expect(presign).toHaveBeenNthCalledWith(1, {
      connectionId: "conn",
      bucket: "bucket",
      key: " manifest.json ",
      expiresInSeconds: 900,
    });
    expect(presign).toHaveBeenNthCalledWith(2, {
      connectionId: "conn",
      bucket: "bucket",
      key: " manifest.json ",
      expiresInSeconds: 900,
      filename: 'report "final".json',
    });
    expect(presign).toHaveBeenNthCalledWith(3, {
      connectionId: "conn",
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: MAX_SIGV4_PRESIGN_SECONDS,
    });
    expect(presign).toHaveBeenNthCalledWith(4, {
      connectionId: "conn",
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: DEFAULT_PRESIGN_SECONDS,
    });
  });

  it("rejects malformed presign IPC requests before adapter signing", async () => {
    const { registerIpc } = await import("./ipc.js");
    const presign = vi.fn(async () => ({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    }));
    const context = {
      s3: { presign },
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = electronMock.handlers.get("object:presign");
    if (!handler) {
      throw new Error("Presign IPC handler was not registered.");
    }

    await expect(handler({}, undefined)).rejects.toThrow("Presign request input must be an object");
    await expect(
      handler(
        {},
        {
          connectionId: "conn",
          bucket: " ",
          key: "manifest.json",
          expiresInSeconds: 900,
        },
      ),
    ).rejects.toThrow("Bucket must not be empty");
    await expect(
      handler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          key: 123,
          expiresInSeconds: 900,
        },
      ),
    ).rejects.toThrow("Object key must be a string");

    expect(presign).not.toHaveBeenCalled();
  });

  it("normalizes browse and preview IPC requests before adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const listPrefix = vi.fn(async () => ({ rows: [] }));
    const preview = vi.fn(async () => ({
      kind: "text" as const,
      title: " manifest.json ",
      bytesFetched: 2,
    }));
    const context = {
      s3: {
        listPrefix,
        preview,
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const listHandler = electronMock.handlers.get("prefix:list");
    const previewHandler = electronMock.handlers.get("object:preview");
    if (!listHandler || !previewHandler) {
      throw new Error("Browse IPC handlers were not registered.");
    }

    await listHandler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: " logs/ ",
        continuationToken: " token ",
        requestId: " list-1 ",
      },
    );
    await listHandler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: " logs/ ",
      },
    );
    await previewHandler(
      {},
      {
        connectionId: " conn ",
        bucket: " bucket ",
        key: " manifest.json ",
        requestId: " preview-1 ",
      },
    );

    expect(listPrefix).toHaveBeenNthCalledWith(
      1,
      {
        connectionId: "conn",
        bucket: "bucket",
        prefix: " logs/ ",
        continuationToken: "token",
        requestId: "list-1",
      },
      { abortSignal: expect.any(AbortSignal) },
    );
    expect(listPrefix).toHaveBeenNthCalledWith(
      2,
      {
        connectionId: "conn",
        bucket: "bucket",
        prefix: " logs/ ",
      },
      { abortSignal: undefined },
    );
    expect(preview).toHaveBeenCalledWith(
      {
        connectionId: "conn",
        bucket: "bucket",
        key: " manifest.json ",
        requestId: "preview-1",
      },
      { abortSignal: expect.any(AbortSignal) },
    );
  });

  it("rejects malformed browse and preview IPC requests before adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const listPrefix = vi.fn(async () => ({ rows: [] }));
    const preview = vi.fn(async () => ({
      kind: "text" as const,
      title: "manifest.json",
      bytesFetched: 2,
    }));
    const context = {
      s3: {
        listPrefix,
        preview,
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const listHandler = electronMock.handlers.get("prefix:list");
    const previewHandler = electronMock.handlers.get("object:preview");
    if (!listHandler || !previewHandler) {
      throw new Error("Browse IPC handlers were not registered.");
    }

    await expect(listHandler({}, undefined)).rejects.toThrow("Prefix list input must be an object");
    await expect(
      listHandler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          prefix: 123,
        },
      ),
    ).rejects.toThrow("Prefix must be a string");
    await expect(
      listHandler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          prefix: "",
          continuationToken: " ",
        },
      ),
    ).rejects.toThrow("Continuation token must be a non-empty string");
    await expect(
      listHandler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          prefix: "",
          continuationToken: 123,
        },
      ),
    ).rejects.toThrow("Continuation token must be a non-empty string");
    await expect(previewHandler({}, undefined)).rejects.toThrow(
      "Preview request input must be an object",
    );
    await expect(
      previewHandler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          key: 123,
        },
      ),
    ).rejects.toThrow("Object key must be a string");

    expect(listPrefix).not.toHaveBeenCalled();
    expect(preview).not.toHaveBeenCalled();
  });

  it("serializes normalized prefix list failures for Electron IPC", async () => {
    const { registerIpc } = await import("./ipc.js");
    const normalized: NormalizedError = {
      category: "network",
      title: "Network error",
      message: "Provider offline.",
      hint: "Check the endpoint and network connection.",
    };
    const listPrefix = vi.fn(async () => {
      throw normalized;
    });
    const context = {
      s3: {
        listPrefix,
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const listHandler = electronMock.handlers.get("prefix:list");
    if (!listHandler) {
      throw new Error("Browse IPC handler was not registered.");
    }

    const thrown = await (
      listHandler(
        {},
        {
          connectionId: "conn",
          bucket: "bucket",
          prefix: "",
        },
      ) as Promise<unknown>
    ).catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(Error);
    const message = (thrown as Error).message;
    const prefixIndex = message.indexOf(NORMALIZED_IPC_ERROR_PREFIX);
    expect(prefixIndex).toBeGreaterThanOrEqual(0);
    expect(JSON.parse(message.slice(prefixIndex + NORMALIZED_IPC_ERROR_PREFIX.length))).toEqual(
      normalized,
    );
  });

  it("normalizes direct browse and inspector IPC scalar arguments before adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const s3 = {
      rememberBucketRegion: vi.fn(async () => undefined),
      deleteBucket: vi.fn(async () => undefined),
      bucketVersioning: vi.fn(async () => "Enabled"),
      directJump: vi.fn(async () => ({ treatedAs: "prefix", rows: { rows: [] } })),
      headObject: vi.fn(async () => ({ key: " manifest.json " })),
    };
    const context = {
      s3,
      configStore: {
        snapshot: {
          schemaVersion: 1,
          connections: [],
          rowSoftCeiling: 250_000,
          alwaysAskDownloadDirectory: false,
          verboseLogging: false,
        },
      },
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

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

  it("rejects malformed direct browse and inspector IPC scalar arguments before adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const s3 = {
      rememberBucketRegion: vi.fn(async () => undefined),
      deleteBucket: vi.fn(async () => undefined),
      bucketVersioning: vi.fn(async () => "Enabled"),
      directJump: vi.fn(async () => ({ treatedAs: "prefix", rows: { rows: [] } })),
      headObject: vi.fn(async () => ({ key: "manifest.json" })),
    };
    const context = {
      s3,
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

    await expect(call("bucket:remember-region", "conn", "bucket", " ")).rejects.toThrow(
      "Region must not be empty",
    );
    await expect(call("bucket:delete", "conn", " ")).rejects.toThrow("Bucket must not be empty");
    await expect(call("bucket:versioning", "conn", " ")).rejects.toThrow(
      "Bucket must not be empty",
    );
    await expect(call("path:jump", "conn", "bucket", 123)).rejects.toThrow("Path must be a string");
    await expect(call("object:head", "conn", "bucket", 123, true)).rejects.toThrow(
      "Object key must be a string",
    );

    expect(s3.rememberBucketRegion).not.toHaveBeenCalled();
    expect(s3.deleteBucket).not.toHaveBeenCalled();
    expect(s3.bucketVersioning).not.toHaveBeenCalled();
    expect(s3.directJump).not.toHaveBeenCalled();
    expect(s3.headObject).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("normalizes connection selection IPC ids before store or adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Generic",
      provider: "custom",
      endpoint: "https://s3.example.test",
      region: "us-east-1",
      addressing: "path",
      pinnedBuckets: [],
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [connection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => connection),
      removeConnection: vi.fn(async () => undefined),
    };
    const stateStore = {
      snapshot: {
        schemaVersion: 1,
        tabs: [],
        layout: {
          inspectorOpen: true,
          transferDrawerOpen: true,
          diagnosticsOpen: false,
        },
        recentReports: [],
      },
    };
    const secretStore = {
      deleteSecret: vi.fn(async () => undefined),
    };
    const s3 = {
      testConnection: vi.fn(async () => ({
        ok: true,
        checkedAt: "2026-06-06T00:00:00.000Z",
        message: "Connected.",
      })),
      listBuckets: vi.fn(async () => []),
    };
    const context = {
      configStore,
      stateStore,
      secretStore,
      s3,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

    await call("connection:test", " conn ");
    await call("bucket:list", " conn ");
    await call("connection:remove", " conn ");

    expect(s3.testConnection).toHaveBeenCalledWith("conn");
    expect(s3.listBuckets).toHaveBeenCalledWith("conn");
    expect(configStore.findConnection).toHaveBeenCalledWith("conn");
    expect(secretStore.deleteSecret).toHaveBeenCalledWith(connection);
    expect(configStore.removeConnection).toHaveBeenCalledWith("conn");
    expect(context.broadcast).toHaveBeenCalledTimes(2);
  });

  it("rejects malformed connection selection IPC ids before store or adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const configStore = {
      findConnection: vi.fn(),
      removeConnection: vi.fn(async () => undefined),
    };
    const secretStore = {
      deleteSecret: vi.fn(async () => undefined),
    };
    const s3 = {
      testConnection: vi.fn(async () => ({ ok: true })),
      listBuckets: vi.fn(async () => []),
    };
    const context = {
      configStore,
      secretStore,
      s3,
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

    await expect(call("connection:test", " ")).rejects.toThrow("Connection id must not be empty");
    await expect(call("bucket:list", 123)).rejects.toThrow("Connection id must be a string");
    await expect(call("connection:remove", {})).rejects.toThrow("Connection id must be a string");

    expect(s3.testConnection).not.toHaveBeenCalled();
    expect(s3.listBuckets).not.toHaveBeenCalled();
    expect(configStore.findConnection).not.toHaveBeenCalled();
    expect(configStore.removeConnection).not.toHaveBeenCalled();
    expect(secretStore.deleteSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("normalizes queue control IPC ids before queue calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const queue = {
      cancelTransfer: vi.fn(),
      retryTransfer: vi.fn(async () => ({ id: "op_retry" })),
      cancelOperation: vi.fn(),
      retryOperation: vi.fn(async () => ({ id: "op_retry_operation" })),
    };
    const context = {
      queue,
    } as unknown as IpcContext;

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

    await call("transfer:cancel", " transfer-1 ");
    await call("transfer:retry", " transfer-2 ");
    await call("operation:cancel", " operation-1 ");
    await call("operation:retry", " operation-2 ");

    expect(queue.cancelTransfer).toHaveBeenCalledWith("transfer-1");
    expect(queue.retryTransfer).toHaveBeenCalledWith("transfer-2");
    expect(queue.cancelOperation).toHaveBeenCalledWith("operation-1");
    expect(queue.retryOperation).toHaveBeenCalledWith("operation-2");
  });

  it("rejects malformed queue control IPC ids before queue calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const queue = {
      cancelTransfer: vi.fn(),
      retryTransfer: vi.fn(async () => ({ id: "op_retry" })),
      cancelOperation: vi.fn(),
      retryOperation: vi.fn(async () => ({ id: "op_retry_operation" })),
    };
    const context = {
      queue,
    } as unknown as IpcContext;

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

    await expect(call("transfer:cancel", " ")).rejects.toThrow(
      "Transfer id must be a non-empty string",
    );
    await expect(call("transfer:retry", 123)).rejects.toThrow(
      "Transfer id must be a non-empty string",
    );
    await expect(call("operation:cancel", {})).rejects.toThrow(
      "Operation id must be a non-empty string",
    );
    await expect(call("operation:retry", [])).rejects.toThrow(
      "Operation id must be a non-empty string",
    );

    expect(queue.cancelTransfer).not.toHaveBeenCalled();
    expect(queue.retryTransfer).not.toHaveBeenCalled();
    expect(queue.cancelOperation).not.toHaveBeenCalled();
    expect(queue.retryOperation).not.toHaveBeenCalled();
  });

  it("normalizes operation IPC inputs before queue calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const download = { connectionId: " conn ", bucket: "bucket" };
    const deletePlan = { connectionId: "conn", bucket: "bucket", keys: ["a.txt"], prefixes: [] };
    const renamePlan = { items: [] };
    const tagEdit = { connectionId: "conn", bucket: "bucket", key: "a.txt", tags: {} };
    const metadataRewrite = {
      connectionId: "conn",
      bucket: "bucket",
      key: "a.txt",
      userMetadata: {},
    };
    const queue = {
      startDownload: vi.fn(async () => ({ id: "op_download" })),
      startUpload: vi.fn(async () => ({ id: "op_upload" })),
      startDelete: vi.fn(async () => ({ id: "op_delete" })),
      startRename: vi.fn(async () => ({ id: "op_rename" })),
      startTagEdit: vi.fn(async () => ({ id: "op_tag" })),
      startMetadataRewrite: vi.fn(async () => ({ id: "op_metadata" })),
    };
    const context = { queue } as unknown as IpcContext;

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

    await call("operation:download", download);
    await call("operation:upload", {
      connectionId: "conn",
      bucket: "bucket",
      prefix: "",
      paths: ["/tmp/upload.txt"],
      conflictPolicy: "overwrite",
    });
    await call("operation:delete", deletePlan);
    await call("operation:rename", " conn ", renamePlan);
    await call("operation:tag-edit", tagEdit);
    await call("operation:metadata-rewrite", metadataRewrite);

    expect(queue.startDownload).toHaveBeenCalledWith(download);
    expect(queue.startUpload).toHaveBeenCalledWith({
      connectionId: "conn",
      bucket: "bucket",
      prefix: "",
      paths: ["/tmp/upload.txt"],
      conflictPolicy: "overwrite",
    });
    expect(queue.startDelete).toHaveBeenCalledWith(deletePlan);
    expect(queue.startRename).toHaveBeenCalledWith("conn", renamePlan);
    expect(queue.startTagEdit).toHaveBeenCalledWith(tagEdit);
    expect(queue.startMetadataRewrite).toHaveBeenCalledWith(metadataRewrite);
  });

  it("rejects malformed operation IPC inputs before queue calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const queue = {
      startDownload: vi.fn(async () => ({ id: "op_download" })),
      startUpload: vi.fn(async () => ({ id: "op_upload" })),
      startDelete: vi.fn(async () => ({ id: "op_delete" })),
      startRename: vi.fn(async () => ({ id: "op_rename" })),
      startTagEdit: vi.fn(async () => ({ id: "op_tag" })),
      startMetadataRewrite: vi.fn(async () => ({ id: "op_metadata" })),
    };
    const context = { queue } as unknown as IpcContext;

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

    await expect(call("operation:download", undefined)).rejects.toThrow(
      "Download operation input must be an object",
    );
    await expect(call("operation:upload", undefined)).rejects.toThrow(
      "Upload operation input must be an object",
    );
    await expect(call("operation:delete", [])).rejects.toThrow(
      "Delete operation input must be an object",
    );
    await expect(call("operation:rename", "conn", null)).rejects.toThrow(
      "Rename operation input must be an object",
    );
    await expect(call("operation:rename", " ", {})).rejects.toThrow(
      "Connection id must not be empty",
    );
    await expect(call("operation:tag-edit", 42)).rejects.toThrow(
      "Tag edit operation input must be an object",
    );
    await expect(call("operation:metadata-rewrite", "bad")).rejects.toThrow(
      "Metadata rewrite operation input must be an object",
    );

    expect(queue.startDownload).not.toHaveBeenCalled();
    expect(queue.startUpload).not.toHaveBeenCalled();
    expect(queue.startDelete).not.toHaveBeenCalled();
    expect(queue.startRename).not.toHaveBeenCalled();
    expect(queue.startTagEdit).not.toHaveBeenCalled();
    expect(queue.startMetadataRewrite).not.toHaveBeenCalled();
  });

  it("normalizes config preference IPC inputs before store calls", async () => {
    const { registerIpc } = await import("./ipc.js");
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
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      queue: { transfers: [] },
      logger: { diagnostics: [], setVerbose: vi.fn() },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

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
    expect(context.logger.setVerbose).toHaveBeenCalledWith(false);
    expect(context.broadcast).toHaveBeenCalledTimes(5);
  });

  it("rejects malformed config preference IPC inputs before store calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const configStore = {
      setDefaultDownloadDirectory: vi.fn(async () => undefined),
      setRowSoftCeiling: vi.fn(async () => undefined),
      setVerboseLogging: vi.fn(async (value: boolean) => value),
    };
    const context = {
      configStore,
      logger: { diagnostics: [], setVerbose: vi.fn() },
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

    await expect(call("config:set-download-preferences", 123, true)).rejects.toThrow(
      "Download directory must be a string",
    );
    await expect(call("config:set-download-preferences", "/tmp/downloads", "true")).rejects.toThrow(
      "Download always-ask preference must be a boolean",
    );
    await expect(call("config:set-row-soft-ceiling", 0)).rejects.toThrow(
      "Row soft ceiling must be a positive finite number",
    );
    await expect(call("config:set-verbose-logging", "true")).rejects.toThrow(
      "Verbose logging preference must be a boolean",
    );

    expect(configStore.setDefaultDownloadDirectory).not.toHaveBeenCalled();
    expect(configStore.setRowSoftCeiling).not.toHaveBeenCalled();
    expect(configStore.setVerboseLogging).not.toHaveBeenCalled();
    expect(context.logger.setVerbose).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("normalizes state IPC inputs before state store calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const state = {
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
    const stateStore = {
      updateTab: vi.fn(async () => state),
      closeTab: vi.fn(async () => state),
      setLayout: vi.fn(async () => state),
    };
    const context = {
      stateStore,
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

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

  it("rejects malformed state IPC inputs before state store calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const stateStore = {
      updateTab: vi.fn(async () => ({ tabs: [] })),
      closeTab: vi.fn(async () => ({ tabs: [] })),
      setLayout: vi.fn(async () => ({ tabs: [] })),
    };
    const context = {
      stateStore,
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;
    const validTab = {
      id: "tab-1",
      prefix: "",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

    await expect(call("state:update-tab", undefined)).rejects.toThrow(
      "State tab input must be an object",
    );
    await expect(call("state:update-tab", { ...validTab, id: " " })).rejects.toThrow(
      "Tab id must be a non-empty string",
    );
    await expect(call("state:update-tab", { ...validTab, prefix: 123 })).rejects.toThrow(
      "Tab prefix must be a string",
    );
    await expect(call("state:update-tab", { ...validTab, filterText: 123 })).rejects.toThrow(
      "Tab filter text must be a string",
    );
    await expect(call("state:update-tab", { ...validTab, selectedKeys: "key" })).rejects.toThrow(
      "Selected keys must be an array",
    );
    await expect(call("state:update-tab", { ...validTab, selectedKeys: [123] })).rejects.toThrow(
      "Selected keys entries must be strings",
    );
    await expect(call("state:update-tab", { ...validTab, selectedRowIds: "row" })).rejects.toThrow(
      "Selected row ids must be an array",
    );
    await expect(call("state:update-tab", { ...validTab, selectedRowIds: [123] })).rejects.toThrow(
      "Selected row ids entries must be strings",
    );
    await expect(call("state:update-tab", { ...validTab, sort: [] })).rejects.toThrow(
      "Sort state must be an object",
    );
    await expect(
      call("state:update-tab", {
        ...validTab,
        sort: { column: "owner", direction: "asc", complete: true },
      }),
    ).rejects.toThrow("Sort column is not supported");
    await expect(
      call("state:update-tab", {
        ...validTab,
        sort: { column: "name", direction: "sideways", complete: true },
      }),
    ).rejects.toThrow("Sort direction is not supported");
    await expect(
      call("state:update-tab", {
        ...validTab,
        sort: { column: "name", direction: "asc", complete: "true" },
      }),
    ).rejects.toThrow("Sort complete state must be a boolean");
    await expect(call("state:update-tab", { ...validTab, historyBack: {} })).rejects.toThrow(
      "Navigation history must be an array",
    );
    await expect(call("state:update-tab", { ...validTab, historyForward: [123] })).rejects.toThrow(
      "Navigation history entries must be objects",
    );
    await expect(call("state:close-tab", {})).rejects.toThrow("Tab id must be a non-empty string");
    await expect(call("state:set-layout", [])).rejects.toThrow(
      "State layout input must be an object",
    );
    await expect(
      call("state:set-layout", {
        inspectorOpen: true,
        transferDrawerOpen: true,
        diagnosticsOpen: "false",
      }),
    ).rejects.toThrow("Diagnostics open state must be a boolean");

    expect(stateStore.updateTab).not.toHaveBeenCalled();
    expect(stateStore.closeTab).not.toHaveBeenCalled();
    expect(stateStore.setLayout).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("aborts tagged prefix list requests", async () => {
    const { registerIpc } = await import("./ipc.js");
    const gate = deferred<{ rows: unknown[] }>();
    let capturedSignal: AbortSignal | undefined;
    const context = {
      s3: {
        listPrefix: vi.fn((_input, options?: { abortSignal?: AbortSignal }) => {
          capturedSignal = options?.abortSignal;
          return gate.promise;
        }),
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const listHandler = electronMock.handlers.get("prefix:list");
    const cancelHandler = electronMock.handlers.get("prefix:list:cancel");
    if (!listHandler || !cancelHandler) {
      throw new Error("Prefix list IPC handlers were not registered.");
    }

    const pending = listHandler(
      {},
      {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        requestId: "list-1",
      },
    );
    expect(capturedSignal?.aborted).toBe(false);

    await cancelHandler({}, "list-1");

    expect(capturedSignal?.aborted).toBe(true);
    gate.resolve({ rows: [] });
    await pending;
  });

  it("aborts tagged preview requests", async () => {
    const { registerIpc } = await import("./ipc.js");
    const gate = deferred<{ kind: "text"; title: string; bytesFetched: number }>();
    let capturedSignal: AbortSignal | undefined;
    const context = {
      s3: {
        preview: vi.fn((_request, options?: { abortSignal?: AbortSignal }) => {
          capturedSignal = options?.abortSignal;
          return gate.promise;
        }),
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const previewHandler = electronMock.handlers.get("object:preview");
    const cancelHandler = electronMock.handlers.get("object:preview:cancel");
    if (!previewHandler || !cancelHandler) {
      throw new Error("Preview IPC handlers were not registered.");
    }

    const pending = previewHandler(
      {},
      {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        requestId: "preview-1",
      },
    );
    expect(capturedSignal?.aborted).toBe(false);

    await cancelHandler({}, "preview-1");

    expect(capturedSignal?.aborted).toBe(true);
    gate.resolve({ kind: "text", title: "manifest.json", bytesFetched: 2 });
    await pending;
  });

  it("rejects malformed cancellable request ids before provider calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const listPrefix = vi.fn(async () => ({ rows: [] }));
    const preview = vi.fn(async () => ({
      kind: "text" as const,
      title: "manifest.json",
      bytesFetched: 2,
    }));
    const context = {
      s3: {
        listPrefix,
        preview,
      },
    } as unknown as IpcContext;

    registerIpc(context);
    const listHandler = electronMock.handlers.get("prefix:list");
    const listCancelHandler = electronMock.handlers.get("prefix:list:cancel");
    const previewHandler = electronMock.handlers.get("object:preview");
    const previewCancelHandler = electronMock.handlers.get("object:preview:cancel");
    if (!listHandler || !listCancelHandler || !previewHandler || !previewCancelHandler) {
      throw new Error("Cancellable IPC handlers were not registered.");
    }

    await expect(
      listHandler(
        {},
        {
          connectionId: "conn" as ConnectionId,
          bucket: "bucket",
          prefix: "",
          requestId: " ",
        },
      ),
    ).rejects.toThrow("Request id must be a non-empty string");
    await expect(
      previewHandler(
        {},
        {
          connectionId: "conn" as ConnectionId,
          bucket: "bucket",
          key: "manifest.json",
          requestId: 123,
        },
      ),
    ).rejects.toThrow("Request id must be a non-empty string");
    await expect(listCancelHandler({}, "")).rejects.toThrow(
      "Request id must be a non-empty string",
    );
    await expect(previewCancelHandler({}, {})).rejects.toThrow(
      "Request id must be a non-empty string",
    );

    expect(listPrefix).not.toHaveBeenCalled();
    expect(preview).not.toHaveBeenCalled();
  });

  it("delegates core IPC handlers to stores, queues, adapters, and platform helpers", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connectionId = "conn" as ConnectionId;
    const tabId = "tab" as TabId;
    const transferId = "transfer" as TransferId;
    const connection = {
      id: connectionId,
      displayName: "Primary",
      provider: "custom",
      endpoint: "https://s3.example.test",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA...TEST",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "verified",
      secretStorage: "plaintext",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const state: AppState = {
      schemaVersion: 1,
      activeTabId: tabId,
      tabs: [
        {
          id: tabId,
          connectionId,
          bucket: "bucket",
          prefix: "",
          filterText: "",
          selectedKeys: [],
          loaded: false,
        },
      ],
      layout: {
        inspectorOpen: true,
        transferDrawerOpen: true,
        diagnosticsOpen: false,
      },
      recentReports: [],
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [connection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      upsertConnection: vi.fn(async () => connection),
      findConnection: vi.fn(() => connection),
      removeConnection: vi.fn(async () => undefined),
      setDefaultDownloadDirectory: vi.fn(async () => undefined),
      setRowSoftCeiling: vi.fn(async () => undefined),
      setVerboseLogging: vi.fn(async (value: unknown) => Boolean(value)),
    };
    const stateStore = {
      snapshot: state,
      updateTab: vi.fn(async () => state),
      closeTab: vi.fn(async () => state),
      setLayout: vi.fn(async () => state),
    };
    const secretStore = {
      saveSecret: vi.fn(async () => undefined),
      deleteSecret: vi.fn(async () => undefined),
    };
    const s3 = {
      testConnection: vi.fn(async () => ({
        ok: true,
        checkedAt: "2026-06-06T00:00:00.000Z",
        message: "Connected.",
      })),
      listBuckets: vi.fn(async () => []),
      deleteBucket: vi.fn(async () => undefined),
      rememberBucketRegion: vi.fn(async () => undefined),
      bucketVersioning: vi.fn(async () => "Enabled"),
      listPrefix: vi.fn(async () => ({ rows: [] })),
      directJump: vi.fn(async () => ({ treatedAs: "prefix", rows: { rows: [] } })),
      headObject: vi.fn(async () => ({ key: "manifest.json" })),
      preview: vi.fn(async () => ({ kind: "text", text: "ok" })),
      presign: vi.fn(async () => ({
        url: "https://signed.example.test",
        expiresInSeconds: 900,
        warnings: [],
      })),
    };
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
    const logger = {
      diagnostics: [],
      setVerbose: vi.fn(),
    };
    const context = {
      configStore,
      stateStore,
      secretStore,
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
    } as unknown as IpcContext;
    const inputSecret = { accessKeyId: "AKIA", secretAccessKey: "secret" };
    importersMock.discoverImportCandidates.mockResolvedValueOnce({
      candidates: [{ id: "import-1", source: "aws", profileName: "default", displayName: "AWS" }],
    });
    importersMock.loadImportMaterial.mockResolvedValueOnce({
      candidate: { displayName: "Imported", endpoint: "https://s3.example.test" },
      secret: inputSecret,
    });
    electronMock.dialog.showOpenDialog
      .mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      })
      .mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads-fallback"],
      })
      .mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/upload-a.txt", "/tmp/upload-folder"],
      });
    electronMock.dialog.showSaveDialog
      .mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/manifest.json",
      })
      .mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads-fallback/manifest.json",
      });

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

    await expect(call("snapshot")).resolves.toMatchObject({ config: configStore.snapshot, state });
    await expect(call("providers")).resolves.toBeInstanceOf(Array);
    await call("capabilities");
    await call("connection:create", {
      displayName: "New",
      provider: "custom",
      endpoint: "https://s3.example.test",
      region: "us-east-1",
      addressing: "path",
      pinnedBuckets: [],
      secret: inputSecret,
    });
    await call("connection:update", { id: connectionId, secret: inputSecret });
    await call("connection:remove", connectionId);
    await expect(call("import:candidates")).resolves.toHaveLength(1);
    await call("import:connection", "import-1");
    await call("connection:test", connectionId);
    await call("bucket:list", connectionId);
    await call("bucket:delete", connectionId, "bucket");
    await call("bucket:remember-region", connectionId, "bucket", "eu-west-1");
    await call("bucket:versioning", connectionId, "bucket");
    await call("prefix:list", { connectionId, bucket: "bucket", prefix: "" });
    await call("path:jump", connectionId, "bucket", "logs/");
    await call("object:head", connectionId, "bucket", "manifest.json", true);
    await call("object:preview", { connectionId, bucket: "bucket", key: "manifest.json" });
    await call("operation:download", { connectionId, bucket: "bucket" });
    await call("operation:upload", {
      connectionId,
      bucket: "bucket",
      prefix: "",
      paths: ["/tmp/upload.txt"],
      conflictPolicy: "overwrite",
    });
    await call("operation:delete", { connectionId, bucket: "bucket", keys: [], prefixes: [] });
    await call("operation:rename", connectionId, { items: [] });
    await call("operation:tag-edit", { connectionId, bucket: "bucket", key: "key", tags: {} });
    await call("operation:metadata-rewrite", {
      connectionId,
      bucket: "bucket",
      key: "key",
      userMetadata: {},
    });
    await call("transfer:cancel", transferId);
    await call("transfer:retry", transferId);
    await call("operation:cancel", "op");
    await call("config:set-download-preferences", "/tmp/downloads", false);
    await call("config:set-row-soft-ceiling", 500_000);
    await call("config:set-verbose-logging", true);
    await expect(call("platform:choose-directory", "/tmp")).resolves.toBe("/tmp/downloads");
    await expect(call("platform:choose-save-path", "/tmp/manifest.json")).resolves.toBe(
      "/tmp/downloads/manifest.json",
    );
    await expect(call("platform:choose-directory")).resolves.toBe("/tmp/downloads-fallback");
    await expect(call("platform:choose-save-path")).resolves.toBe(
      "/tmp/downloads-fallback/manifest.json",
    );
    await expect(call("platform:choose-upload-paths")).resolves.toEqual([
      "/tmp/upload-a.txt",
      "/tmp/upload-folder",
    ]);
    await expect(call("platform:path-exists", "/tmp")).resolves.toBe(true);
    await expect(call("platform:path-exists", "/tmp/bucky-ipc-definitely-missing")).resolves.toBe(
      false,
    );
    await call("platform:reveal", "/tmp/downloads/manifest.json");
    await call("platform:open", "/tmp/downloads/manifest.json");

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
    await call("state:update-tab", state.tabs[0] as BrowseTabState);
    await call("state:close-tab", tabId);
    await call("state:set-layout", state.layout);

    expect(secretStore.saveSecret).toHaveBeenCalled();
    expect(secretStore.deleteSecret).toHaveBeenCalledWith(connection);
    expect(s3.presign).not.toHaveBeenCalled();
    expect(configStore.setVerboseLogging).toHaveBeenCalledWith(true);
    expect(logger.setVerbose).toHaveBeenCalledWith(true);
    expect(electronMock.shell.showItemInFolder).toHaveBeenCalledWith(
      "/tmp/downloads/manifest.json",
    );
    expect(electronMock.shell.openPath).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
  });

  it("normalizes platform IPC path inputs before platform helpers run", async () => {
    const { registerIpc } = await import("./ipc.js");
    const context = {
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      configStore: {
        snapshot: {
          schemaVersion: 1,
          connections: [],
          rowSoftCeiling: 250_000,
          alwaysAskDownloadDirectory: false,
          verboseLogging: false,
        },
      },
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
    } as unknown as IpcContext;
    electronMock.dialog.showOpenDialog.mockResolvedValueOnce({
      canceled: false,
      filePaths: ["/tmp/downloads"],
    });
    electronMock.dialog.showSaveDialog.mockResolvedValueOnce({
      canceled: false,
      filePath: "/tmp/downloads/report.txt",
    });

    registerIpc(context);
    const call = async (channel: string, ...args: unknown[]) => {
      const handler = electronMock.handlers.get(channel);
      if (!handler) {
        throw new Error(`Missing handler for ${channel}`);
      }
      return handler({}, ...args);
    };

    await expect(call("platform:choose-directory", 42)).resolves.toBe("/tmp/downloads");
    await expect(call("platform:choose-save-path", " ")).resolves.toBe("/tmp/downloads/report.txt");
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

  it("requires explicit HTTP warning acceptance for imported connections with secrets", async () => {
    const { registerIpc } = await import("./ipc.js");
    const inputSecret = {
      accessKeyId: " AKIA ",
      secretAccessKey: " secret ",
      sessionToken: " token ",
      sessionExpiresAt: 123,
    };
    const normalizedSecret = {
      accessKeyId: "AKIA",
      secretAccessKey: "secret",
      sessionToken: "token",
    };
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Imported",
      provider: "custom",
      endpoint: "HTTP://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "plaintext",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [connection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      upsertConnection: vi.fn(async () => connection),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;
    importersMock.loadImportMaterial.mockResolvedValue({
      candidate: {
        id: "rclone:local",
        source: "rclone",
        profileName: "local",
        displayName: "Imported",
        endpoint: "HTTP://127.0.0.1:9000",
        requiresHttpWarning: false,
        hasSecret: true,
      },
      secret: inputSecret,
    });

    registerIpc(context);
    const handler = electronMock.handlers.get("import:connection");
    if (!handler) {
      throw new Error("Import IPC handler was not registered.");
    }

    await expect(handler({}, "rclone:local")).rejects.toThrow(
      "Import requires explicit acceptance",
    );
    expect(configStore.upsertConnection).not.toHaveBeenCalled();

    await expect(handler({}, "rclone:local", "true")).rejects.toThrow(
      "Import requires explicit acceptance",
    );
    expect(configStore.upsertConnection).not.toHaveBeenCalled();

    await handler({}, "rclone:local", true);

    expect(configStore.upsertConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "HTTP://127.0.0.1:9000",
        acceptedHttpWarning: true,
        secret: normalizedSecret,
      }),
    );
    expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, normalizedSecret);
    expect(context.broadcast).toHaveBeenCalled();
  });

  it("normalizes import candidate IPC ids before loading material", async () => {
    const { registerIpc } = await import("./ipc.js");
    importersMock.loadImportMaterial.mockResolvedValueOnce(undefined);

    registerIpc({} as unknown as IpcContext);
    const handler = electronMock.handlers.get("import:connection");
    if (!handler) {
      throw new Error("Import IPC handler was not registered.");
    }

    await expect(handler({}, " import-1 ")).rejects.toThrow("no readable secret material");

    expect(importersMock.loadImportMaterial).toHaveBeenCalledWith("import-1");
  });

  it("rejects malformed import candidate IPC ids before loading material", async () => {
    const { registerIpc } = await import("./ipc.js");
    const configStore = { upsertConnection: vi.fn(async () => undefined) };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      secretStore,
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = electronMock.handlers.get("import:connection");
    if (!handler) {
      throw new Error("Import IPC handler was not registered.");
    }

    await expect(handler({}, " ")).rejects.toThrow(
      "Import candidate id must be a non-empty string",
    );
    await expect(handler({}, 123)).rejects.toThrow(
      "Import candidate id must be a non-empty string",
    );

    expect(importersMock.loadImportMaterial).not.toHaveBeenCalled();
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("rejects malformed imported secret material before touching stores", async () => {
    const { registerIpc } = await import("./ipc.js");
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      upsertConnection: vi.fn(async () => undefined),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;
    importersMock.loadImportMaterial.mockResolvedValue({
      candidate: {
        id: "aws:default",
        source: "aws",
        profileName: "default",
        displayName: "Imported",
        endpoint: "https://s3.example.test",
      },
      secret: { accessKeyId: "AKIA" },
    });

    registerIpc(context);
    const handler = electronMock.handlers.get("import:connection");
    if (!handler) {
      throw new Error("Import IPC handler was not registered.");
    }

    await expect(handler({}, "aws:default")).rejects.toThrow("no readable secret material");

    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("imports connections with provider defaults when candidates omit connection hints", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Imported default",
      provider: "cloudflare-r2",
      endpoint: "https://<account-id>.r2.cloudflarestorage.com",
      region: "auto",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "plaintext",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [connection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      upsertConnection: vi.fn(async () => connection),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;
    const normalizedSecret = {
      accessKeyId: "AKIA",
      secretAccessKey: "secret",
      sessionExpiresAt: "2026-06-08T12:00:00.000Z",
    };
    importersMock.loadImportMaterial.mockResolvedValue({
      candidate: {
        id: "aws:default",
        source: "aws",
        profileName: "default",
        displayName: "Imported default",
        provider: "cloudflare-r2",
      },
      secret: {
        accessKeyId: " AKIA ",
        secretAccessKey: " secret ",
        sessionExpiresAt: " 2026-06-08T12:00:00.000Z ",
      },
    });

    registerIpc(context);
    const handler = electronMock.handlers.get("import:connection");
    if (!handler) {
      throw new Error("Import IPC handler was not registered.");
    }

    await handler({}, "aws:default");

    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      displayName: "Imported default",
      provider: "cloudflare-r2",
      endpoint: "https://<account-id>.r2.cloudflarestorage.com",
      region: "auto",
      addressing: "path",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      secret: normalizedSecret,
    });
    expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, normalizedSecret);
    expect(context.broadcast).toHaveBeenCalled();
  });

  it("requires explicit HTTP warning acceptance for manually created connections with secrets", async () => {
    const { registerIpc } = await import("./ipc.js");
    const inputSecret = { accessKeyId: "AKIA", secretAccessKey: "secret" };
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Local endpoint",
      provider: "custom",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "plaintext",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [connection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      upsertConnection: vi.fn(async () => connection),
      findConnection: vi.fn(),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;
    const input = {
      displayName: "Local endpoint",
      provider: "custom",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      secret: inputSecret,
    };

    registerIpc(context);
    const handler = electronMock.handlers.get("connection:create");
    if (!handler) {
      throw new Error("Create connection IPC handler was not registered.");
    }

    await expect(handler({}, input)).rejects.toThrow("explicit acceptance");
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();

    await expect(handler({}, { ...input, acceptedHttpWarning: "true" })).rejects.toThrow(
      "explicit acceptance",
    );
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();

    await handler({}, { ...input, acceptedHttpWarning: true });

    expect(configStore.upsertConnection).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: "http://127.0.0.1:9000", acceptedHttpWarning: true }),
    );
    expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, inputSecret);
    expect(context.broadcast).toHaveBeenCalled();
  });

  it("normalizes connection secrets before create and update store writes", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Object storage",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "plaintext",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [connection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => connection),
      upsertConnection: vi.fn(async () => connection),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;
    const rawSecret = {
      accessKeyId: " AKIA ",
      secretAccessKey: " secret ",
      sessionToken: " token ",
      sessionExpiresAt: " 2026-06-08T12:00:00+00:00 ",
    };
    const normalizedSecret = {
      accessKeyId: "AKIA",
      secretAccessKey: "secret",
      sessionToken: "token",
      sessionExpiresAt: "2026-06-08T12:00:00.000Z",
    };
    const blankExpirySecret = {
      accessKeyId: " AKIA_BLANK ",
      secretAccessKey: " blank-secret ",
      sessionToken: " blank-token ",
      sessionExpiresAt: " ",
    };
    const normalizedBlankExpirySecret = {
      accessKeyId: "AKIA_BLANK",
      secretAccessKey: "blank-secret",
      sessionToken: "blank-token",
    };
    const malformedExpirySecret = {
      accessKeyId: " AKIA_BAD_EXPIRY ",
      secretAccessKey: " malformed-secret ",
      sessionToken: " malformed-token ",
      sessionExpiresAt: "not-a-date",
    };
    const normalizedMalformedExpirySecret = {
      accessKeyId: "AKIA_BAD_EXPIRY",
      secretAccessKey: "malformed-secret",
      sessionToken: "malformed-token",
    };

    registerIpc(context);
    const createHandler = electronMock.handlers.get("connection:create");
    const updateHandler = electronMock.handlers.get("connection:update");
    if (!createHandler || !updateHandler) {
      throw new Error("Connection IPC handlers were not registered.");
    }

    await createHandler(
      {},
      {
        displayName: " Object storage ",
        provider: "custom",
        endpoint: " https://objects.example.test ",
        region: " us-east-1 ",
        addressing: "path",
        customCaBundlePath: "/etc/ssl/custom-ca.pem",
        skipTlsVerify: "false",
        acceptedHttpWarning: "true",
        pinnedBuckets: [" logs ", "logs", "reports"],
        secret: rawSecret,
      },
    );
    await updateHandler(
      {},
      {
        id: connection.id,
        customCaBundlePath: " ",
        pinnedBuckets: [" media ", "media"],
        secret: rawSecret,
      },
    );
    await updateHandler(
      {},
      {
        id: connection.id,
        secret: blankExpirySecret,
      },
    );
    await updateHandler(
      {},
      {
        id: connection.id,
        secret: malformedExpirySecret,
      },
    );

    expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        displayName: "Object storage",
        endpoint: "https://objects.example.test",
        region: "us-east-1",
        skipTlsVerify: false,
        acceptedHttpWarning: false,
        customCaBundlePath: "/etc/ssl/custom-ca.pem",
        pinnedBuckets: ["logs", "reports"],
        secret: normalizedSecret,
      }),
    );
    expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        id: connection.id,
        customCaBundlePath: undefined,
        pinnedBuckets: ["media"],
        secret: normalizedSecret,
      }),
    );
    expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        id: connection.id,
        secret: normalizedBlankExpirySecret,
      }),
    );
    expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
      4,
      expect.objectContaining({
        id: connection.id,
        secret: normalizedMalformedExpirySecret,
      }),
    );
    expect(secretStore.saveSecret).toHaveBeenNthCalledWith(1, connection, normalizedSecret);
    expect(secretStore.saveSecret).toHaveBeenNthCalledWith(2, connection, normalizedSecret);
    expect(secretStore.saveSecret).toHaveBeenNthCalledWith(
      3,
      connection,
      normalizedBlankExpirySecret,
    );
    expect(secretStore.saveSecret).toHaveBeenNthCalledWith(
      4,
      connection,
      normalizedMalformedExpirySecret,
    );
  });

  it("normalizes optional connection metadata updates before store writes", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Object storage",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "plaintext",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [connection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => connection),
      upsertConnection: vi.fn(async () => connection),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const updateHandler = electronMock.handlers.get("connection:update");
    if (!updateHandler) {
      throw new Error("Connection update IPC handler was not registered.");
    }

    await updateHandler(
      {},
      {
        id: " conn ",
        displayName: " Regional storage ",
        provider: "aws-s3",
        endpoint: " https://regional.example.test ",
        region: " eu-west-1 ",
        addressing: "virtual",
        skipTlsVerify: "true",
        acceptedHttpWarning: true,
      },
    );

    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      id: connection.id,
      displayName: "Regional storage",
      provider: "aws-s3",
      endpoint: "https://regional.example.test",
      region: "eu-west-1",
      addressing: "virtual",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
    });
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).toHaveBeenCalled();
  });

  it("rejects malformed connection metadata before touching stores", async () => {
    const { registerIpc } = await import("./ipc.js");
    const configStore = {
      findConnection: vi.fn(),
      upsertConnection: vi.fn(async () => undefined),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      secretStore,
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;
    const inputSecret = { accessKeyId: "AKIA", secretAccessKey: "secret" };
    const validCreateInput = {
      displayName: "Object storage",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      addressing: "path",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      secret: inputSecret,
    };

    registerIpc(context);
    const createHandler = electronMock.handlers.get("connection:create");
    const updateHandler = electronMock.handlers.get("connection:update");
    if (!createHandler || !updateHandler) {
      throw new Error("Connection IPC handlers were not registered.");
    }

    await expect(createHandler({}, undefined)).rejects.toThrow(
      "Connection input must be an object",
    );
    await expect(updateHandler({}, [])).rejects.toThrow("Connection input must be an object");
    await expect(updateHandler({}, { id: " " })).rejects.toThrow(
      "Connection update requires a string connection id",
    );
    await expect(createHandler({}, { ...validCreateInput, provider: "legacy" })).rejects.toThrow(
      "Connection provider is not supported",
    );
    await expect(createHandler({}, { ...validCreateInput, addressing: "website" })).rejects.toThrow(
      "Connection addressing mode is not supported",
    );
    await expect(createHandler({}, { ...validCreateInput, displayName: 42 })).rejects.toThrow(
      "Connection display name must be a string",
    );
    await expect(createHandler({}, { ...validCreateInput, displayName: " " })).rejects.toThrow(
      "Connection display name must not be empty",
    );
    await expect(createHandler({}, { ...validCreateInput, pinnedBuckets: "logs" })).rejects.toThrow(
      "Pinned buckets must be an array",
    );
    await expect(
      createHandler({}, { ...validCreateInput, pinnedBuckets: ["logs", 7] }),
    ).rejects.toThrow("Pinned bucket names must be non-empty strings");
    await expect(updateHandler({}, { id: "conn", endpoint: 42 })).rejects.toThrow(
      "Connection endpoint must be a string",
    );
    await expect(updateHandler({}, { id: "conn", endpoint: " " })).rejects.toThrow(
      "Connection endpoint must not be empty",
    );
    await expect(updateHandler({}, { id: "conn", pinnedBuckets: "logs" })).rejects.toThrow(
      "Pinned buckets must be an array",
    );
    await expect(updateHandler({}, { id: "conn", customCaBundlePath: 123 })).rejects.toThrow(
      "Custom CA bundle path must be a string",
    );

    expect(configStore.findConnection).not.toHaveBeenCalled();
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("rejects malformed connection secrets before touching stores", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Object storage",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "plaintext",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [connection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => connection),
      upsertConnection: vi.fn(async () => connection),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const createHandler = electronMock.handlers.get("connection:create");
    const updateHandler = electronMock.handlers.get("connection:update");
    if (!createHandler || !updateHandler) {
      throw new Error("Connection IPC handlers were not registered.");
    }

    await expect(
      createHandler(
        {},
        {
          displayName: "Object storage",
          provider: "custom",
          endpoint: "https://objects.example.test",
          region: "us-east-1",
          addressing: "path",
          secret: "secret",
        },
      ),
    ).rejects.toThrow("credentials require");
    await expect(
      createHandler(
        {},
        {
          displayName: "Object storage",
          provider: "custom",
          endpoint: "https://objects.example.test",
          region: "us-east-1",
          addressing: "path",
          secret: { accessKeyId: "AKIA" },
        },
      ),
    ).rejects.toThrow("credentials require");
    await expect(
      updateHandler(
        {},
        {
          id: connection.id,
          secret: "secret",
        },
      ),
    ).rejects.toThrow("credentials require");
    await expect(
      updateHandler(
        {},
        {
          id: connection.id,
          secret: { accessKeyId: "AKIA" },
        },
      ),
    ).rejects.toThrow("credentials require");

    expect(configStore.findConnection).not.toHaveBeenCalled();
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("rejects updates for missing connections before persisting", async () => {
    const { registerIpc } = await import("./ipc.js");
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => undefined),
      upsertConnection: vi.fn(async () => undefined),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const updateHandler = electronMock.handlers.get("connection:update");
    if (!updateHandler) {
      throw new Error("Connection IPC handler was not registered.");
    }

    await expect(
      updateHandler({}, { id: "missing", endpoint: "http://127.0.0.1:9000" }),
    ).rejects.toThrow("Connection not found.");

    expect(configStore.findConnection).toHaveBeenCalledWith("missing");
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("requires explicit HTTP warning acceptance when updates move stored secrets to HTTP", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Object storage",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "keyring",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const updatedConnection = {
      ...connection,
      endpoint: "http://127.0.0.1:9000",
      acceptedHttpWarning: true,
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [updatedConnection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => connection),
      upsertConnection: vi.fn(async () => updatedConnection),
    };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore: { saveSecret: vi.fn(async () => undefined) },
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = electronMock.handlers.get("connection:update");
    if (!handler) {
      throw new Error("Update connection IPC handler was not registered.");
    }

    await expect(handler({}, { id: " conn ", endpoint: "http://127.0.0.1:9000" })).rejects.toThrow(
      "explicit acceptance",
    );
    expect(configStore.findConnection).toHaveBeenCalledWith(connection.id);
    expect(configStore.upsertConnection).not.toHaveBeenCalled();

    await handler(
      {},
      { id: " conn ", endpoint: "http://127.0.0.1:9000", acceptedHttpWarning: true },
    );

    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      id: connection.id,
      endpoint: "http://127.0.0.1:9000",
      acceptedHttpWarning: true,
    });
    expect(context.broadcast).toHaveBeenCalled();
  });

  it("allows metadata-only keyring connections to move to HTTP without warning acceptance", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Metadata-only endpoint",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "keyring",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const updatedConnection = {
      ...connection,
      endpoint: "http://127.0.0.1:9000",
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [updatedConnection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => connection),
      upsertConnection: vi.fn(async () => updatedConnection),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = electronMock.handlers.get("connection:update");
    if (!handler) {
      throw new Error("Update connection IPC handler was not registered.");
    }

    await handler({}, { id: " conn ", endpoint: "http://127.0.0.1:9000" });

    expect(configStore.findConnection).toHaveBeenCalledWith(connection.id);
    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      id: connection.id,
      endpoint: "http://127.0.0.1:9000",
    });
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).toHaveBeenCalled();
  });

  it("strips plaintext fallback secrets from renderer snapshots", async () => {
    const { registerIpc } = await import("./ipc.js");
    const state: AppState = {
      schemaVersion: 1,
      tabs: [],
      layout: {
        inspectorOpen: true,
        transferDrawerOpen: true,
        diagnosticsOpen: false,
      },
      recentReports: [],
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
        connections: [
          {
            id: "conn_plaintext" as ConnectionId,
            displayName: "Plaintext fallback",
            provider: "custom",
            endpoint: "https://objects.example.test",
            region: "us-east-1",
            addressing: "path",
            maskedAccessKeyId: "AKIA...TEST",
            skipTlsVerify: false,
            acceptedHttpWarning: false,
            pinnedBuckets: [],
            bucketRegions: {},
            status: "unverified",
            secretStorage: "plaintext",
            plaintextSecret: {
              accessKeyId: "AKIA_SECRET",
              secretAccessKey: "raw-secret",
              sessionToken: "raw-token",
              disclosureAcceptedAt: "2026-06-06T00:00:00.000Z",
            },
            createdAt: "2026-06-06T00:00:00.000Z",
            updatedAt: "2026-06-06T00:00:00.000Z",
          },
        ],
      },
    };
    const context = {
      configStore,
      stateStore: { snapshot: state },
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: false,
        importAwsReadable: false,
        importRcloneReadable: false,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = electronMock.handlers.get("snapshot");
    if (!handler) {
      throw new Error("Snapshot IPC handler was not registered.");
    }

    const result = await handler({});

    expect(result).toMatchObject({
      config: {
        connections: [
          expect.objectContaining({
            id: "conn_plaintext",
            secretStorage: "plaintext",
          }),
        ],
      },
    });
    expect(result).not.toHaveProperty("config.connections.0.plaintextSecret");
    expect(JSON.stringify(result)).not.toContain("raw-secret");
    expect(JSON.stringify(result)).not.toContain("raw-token");
  });

  it("requires HTTP warning acceptance when plaintext fallback secrets move to HTTP", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Object storage",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "plaintext",
      plaintextSecret: {
        accessKeyId: "AKIA",
        secretAccessKey: 123,
        sessionToken: "token",
        disclosureAcceptedAt: "2026-06-06T00:00:00.000Z",
      },
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const updatedConnection = {
      ...connection,
      endpoint: "http://127.0.0.1:9000",
      acceptedHttpWarning: true,
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [updatedConnection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => connection),
      upsertConnection: vi.fn(async () => updatedConnection),
    };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore: { saveSecret: vi.fn(async () => undefined) },
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: false,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = electronMock.handlers.get("connection:update");
    if (!handler) {
      throw new Error("Update connection IPC handler was not registered.");
    }

    await expect(handler({}, { id: " conn ", endpoint: "http://127.0.0.1:9000" })).rejects.toThrow(
      "explicit acceptance",
    );
    expect(configStore.upsertConnection).not.toHaveBeenCalled();

    await handler(
      {},
      { id: " conn ", endpoint: "http://127.0.0.1:9000", acceptedHttpWarning: true },
    );

    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      id: connection.id,
      endpoint: "http://127.0.0.1:9000",
      acceptedHttpWarning: true,
    });
    expect(context.broadcast).toHaveBeenCalled();
  });

  it("allows partial non-credential updates on accepted HTTP connections", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Local endpoint",
      provider: "custom",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      pinnedBuckets: ["logs"],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "keyring",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [connection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => connection),
      upsertConnection: vi.fn(async () => connection),
    };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore: { saveSecret: vi.fn(async () => undefined) },
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = electronMock.handlers.get("connection:update");
    if (!handler) {
      throw new Error("Update connection IPC handler was not registered.");
    }

    await handler({}, { id: connection.id, pinnedBuckets: ["logs", "reports"] });

    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      id: connection.id,
      pinnedBuckets: ["logs", "reports"],
    });
  });

  it("uses persisted HTTP warning acceptance when accepted connections rotate secrets", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Local endpoint",
      provider: "custom",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "keyring",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const rotatedSecret = { accessKeyId: "NEWKEY", secretAccessKey: "new-secret" };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [connection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => connection),
      upsertConnection: vi.fn(async () => connection),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      secretStore,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = electronMock.handlers.get("connection:update");
    if (!handler) {
      throw new Error("Update connection IPC handler was not registered.");
    }

    await expect(
      handler({}, { id: connection.id, acceptedHttpWarning: false, secret: rotatedSecret }),
    ).rejects.toThrow("explicit acceptance");
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();

    await handler({}, { id: connection.id, secret: rotatedSecret });

    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      id: connection.id,
      secret: rotatedSecret,
    });
    expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, rotatedSecret);
    expect(context.broadcast).toHaveBeenCalled();
  });
});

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
