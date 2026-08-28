/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NORMALIZED_IPC_ERROR_PREFIX } from "../../shared/constants.js";
import type { ConnectionId, NormalizedError, PresignRequest } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { electronMock, getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

type PreviewResult = { kind: "text"; title: string; bytesFetched: number };

function makeBrowserHarness(
  overrides: {
    listBuckets?: ReturnType<typeof vi.fn>;
    listPrefix?: ReturnType<typeof vi.fn>;
    preview?: ReturnType<typeof vi.fn>;
    presign?: ReturnType<typeof vi.fn>;
  } = {},
) {
  const listBuckets = overrides.listBuckets ?? vi.fn(async () => []);
  const listPrefix = overrides.listPrefix ?? vi.fn(async () => ({ rows: [] }));
  const preview =
    overrides.preview ??
    vi.fn(async () => ({ kind: "text" as const, title: " manifest.json ", bytesFetched: 2 }));
  const presign =
    overrides.presign ??
    vi.fn(async () => ({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    }));
  const context = {
    s3: { listBuckets, listPrefix, preview, presign },
  } as unknown as IpcContext;
  return { context, listBuckets, listPrefix, preview, presign };
}

async function register(context: IpcContext): Promise<void> {
  const { registerIpc } = await import("./ipc.js");
  registerIpc(context);
}

const mainWindowWebContents = Symbol("main-window-web-contents");
const call = async (channel: string, ...args: unknown[]) =>
  getIpcHandler(channel)({ sender: mainWindowWebContents }, ...args);

describe("IPC browser handlers", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  describe("request normalization", () => {
    it("normalizes browse and preview IPC requests before adapter calls", async () => {
      const { context, listPrefix, preview } = makeBrowserHarness();

      await register(context);

      await call("prefix:list", {
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: " logs/ ",
        continuationToken: " token ",
        requestId: " list-1 ",
      });
      await call("prefix:list", {
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: " logs/ ",
      });
      await call("object:preview", {
        connectionId: " conn ",
        bucket: " bucket ",
        key: " manifest.json ",
        requestId: " preview-1 ",
      });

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

    it("generates presigned URLs without implicitly copying them to the clipboard", async () => {
      const { context, presign } = makeBrowserHarness();
      const request: PresignRequest = {
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "manifest.json",
        expiresInSeconds: 900,
      };

      await register(context);
      const result = await call("object:presign", request);

      expect(result).toEqual({
        url: "https://signed.example.test",
        expiresInSeconds: 900,
        warnings: [],
      });
      expect(presign).toHaveBeenCalledWith(request);
      expect(electronMock.clipboard.writeText).not.toHaveBeenCalled();
    });
  });

  describe("input rejection", () => {
    it.each([
      ["prefix:list", undefined, "Prefix list input must be an object"],
      [
        "prefix:list",
        { connectionId: "conn", bucket: "bucket", prefix: "", continuationToken: 123 },
        "Continuation token must be a non-empty string",
      ],
      ["object:preview", undefined, "Preview request input must be an object"],
      ["object:presign", undefined, "Presign request input must be an object"],
      [
        "object:presign",
        { connectionId: "conn", bucket: " ", key: "manifest.json", expiresInSeconds: 900 },
        "Bucket must not be empty",
      ],
      [
        "object:presign",
        { connectionId: "conn", bucket: "bucket", key: 123, expiresInSeconds: 900 },
        "Object key must be a string",
      ],
      ["prefix:list:cancel", "", "Request id must be a non-empty string"],
      ["object:preview:cancel", {}, "Request id must be a non-empty string"],
    ])("rejects malformed %s input before adapter calls (%#)", async (channel, input, message) => {
      const { context, listPrefix, preview, presign } = makeBrowserHarness();

      await register(context);

      await expect(call(channel, input)).rejects.toThrow(message);

      expect(listPrefix).not.toHaveBeenCalled();
      expect(preview).not.toHaveBeenCalled();
      expect(presign).not.toHaveBeenCalled();
    });
  });

  describe("cancellation", () => {
    it("aborts tagged prefix list requests", async () => {
      const gate = Promise.withResolvers<{ rows: unknown[] }>();
      let capturedSignal: AbortSignal | undefined;
      const { context } = makeBrowserHarness({
        listPrefix: vi.fn((_input, options?: { abortSignal?: AbortSignal }) => {
          capturedSignal = options?.abortSignal;
          return gate.promise;
        }),
      });

      await register(context);

      const pending = call("prefix:list", {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        requestId: "list-1",
      });
      expect(capturedSignal?.aborted).toBe(false);

      await call("prefix:list:cancel", "list-1");

      expect(capturedSignal?.aborted).toBe(true);
      gate.resolve({ rows: [] });
      await pending;
    });

    it("keeps newer tagged prefix list controllers when request ids overlap", async () => {
      const firstGate = Promise.withResolvers<{ rows: unknown[] }>();
      const secondGate = Promise.withResolvers<{ rows: unknown[] }>();
      const capturedSignals: AbortSignal[] = [];
      const { context } = makeBrowserHarness({
        listPrefix: vi.fn((_input, options?: { abortSignal?: AbortSignal }) => {
          if (options?.abortSignal) {
            capturedSignals.push(options.abortSignal);
          }
          return capturedSignals.length === 1 ? firstGate.promise : secondGate.promise;
        }),
      });

      await register(context);

      const request = {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        requestId: "list-1",
      };
      const firstPending = call("prefix:list", request);
      const secondPending = call("prefix:list", request);

      expect(capturedSignals).toHaveLength(2);

      await call("prefix:list:cancel", "list-1");

      expect(capturedSignals[0]?.aborted).toBe(false);
      expect(capturedSignals[1]?.aborted).toBe(true);
      firstGate.resolve({ rows: [] });
      secondGate.resolve({ rows: [] });
      await Promise.all([firstPending, secondPending]);
    });

    it("aborts tagged preview requests", async () => {
      const gate = Promise.withResolvers<PreviewResult>();
      let capturedSignal: AbortSignal | undefined;
      const { context } = makeBrowserHarness({
        preview: vi.fn((_request, options?: { abortSignal?: AbortSignal }) => {
          capturedSignal = options?.abortSignal;
          return gate.promise;
        }),
      });

      await register(context);

      const pending = call("object:preview", {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        requestId: "preview-1",
      });
      expect(capturedSignal?.aborted).toBe(false);

      await call("object:preview:cancel", "preview-1");

      expect(capturedSignal?.aborted).toBe(true);
      gate.resolve({ kind: "text", title: "manifest.json", bytesFetched: 2 });
      await pending;
    });
  });

  describe("failure serialization", () => {
    it("serializes normalized bucket list failures for Electron IPC", async () => {
      const normalized: NormalizedError = {
        category: "region-mismatch",
        title: "Bucket region mismatch",
        message: "The configured region is incorrect.",
        hint: "Use the detected region and retry.",
        correctRegion: "eu-central-1",
      };
      const { context } = makeBrowserHarness({
        listBuckets: vi.fn(async () => {
          throw normalized;
        }),
      });

      await register(context);

      const thrown = await call("bucket:list", "conn").catch((error: unknown) => error);

      expect(thrown).toBeInstanceOf(Error);
      const message = (thrown as Error).message;
      const prefixIndex = message.indexOf(NORMALIZED_IPC_ERROR_PREFIX);
      expect(prefixIndex).toBeGreaterThanOrEqual(0);
      expect(JSON.parse(message.slice(prefixIndex + NORMALIZED_IPC_ERROR_PREFIX.length))).toEqual(
        normalized,
      );
    });

    it("serializes normalized prefix list failures for Electron IPC", async () => {
      const normalized: NormalizedError = {
        category: "network",
        title: "Network error",
        message: "Provider offline.",
        hint: "Check the endpoint and network connection.",
      };
      const { context } = makeBrowserHarness({
        listPrefix: vi.fn(async () => {
          throw normalized;
        }),
      });

      await register(context);

      const thrown = await call("prefix:list", {
        connectionId: "conn",
        bucket: "bucket",
        prefix: "",
      }).catch((error: unknown) => error);

      expect(thrown).toBeInstanceOf(Error);
      const message = (thrown as Error).message;
      const prefixIndex = message.indexOf(NORMALIZED_IPC_ERROR_PREFIX);
      expect(prefixIndex).toBeGreaterThanOrEqual(0);
      expect(JSON.parse(message.slice(prefixIndex + NORMALIZED_IPC_ERROR_PREFIX.length))).toEqual(
        normalized,
      );
    });
  });
});
