/* oxlint-disable vitest/require-mock-type-parameters */
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";

const fsMock = vi.hoisted(() => ({
  openFailPaths: new Set<string>(),
  closeFailPaths: new Set<string>(),
  syncFailPaths: new Set<string>(),
}));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    open: vi.fn(async (...args: Parameters<typeof actual.open>) => {
      const [path] = args;
      if (typeof path === "string" && fsMock.openFailPaths.has(path)) {
        throw new Error("directory open failed");
      }
      const handle = await actual.open(...args);
      if (typeof path !== "string" || !fsMock.closeFailPaths.has(path)) {
        if (typeof path === "string" && fsMock.syncFailPaths.has(path)) {
          return new Proxy(handle, {
            get(target, property, receiver) {
              if (property === "sync") {
                return async () => {
                  throw new Error("directory sync failed");
                };
              }
              const value = Reflect.get(target, property, receiver);
              return typeof value === "function" ? value.bind(target) : value;
            },
          });
        }
        return handle;
      }
      return new Proxy(handle, {
        get(target, property, receiver) {
          if (property === "close") {
            return async () => {
              await target.close();
              throw new Error("directory close failed");
            };
          }
          const value = Reflect.get(target, property, receiver);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    }),
  };
});

import { mkdtemp, readFile, rm } from "node:fs/promises";
import type { ConnectionId, OperationReport } from "../shared/types.js";
import type { Logger } from "./logger.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "./s3Adapter.js";

const connectionId = "conn" as ConnectionId;

describe("OperationQueue directory sync fallback", () => {
  it("keeps completed downloads succeeded when best-effort directory open fails", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-dir-sync-open-"));
    fsMock.openFailPaths.add(root);
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          message: "Download complete.",
        }),
      );
    } finally {
      fsMock.openFailPaths.delete(root);
      await rm(join(root, "file.txt"), { force: true });
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps completed downloads succeeded when best-effort directory handle close fails", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-dir-sync-close-"));
    fsMock.closeFailPaths.add(root);
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          message: "Download complete.",
        }),
      );
    } finally {
      fsMock.closeFailPaths.delete(root);
      await rm(join(root, "file.txt"), { force: true });
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps completed downloads succeeded when best-effort directory sync fails", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-dir-sync-fail-"));
    fsMock.syncFailPaths.add(root);
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 5,
        ETag: '"5d41402abc4b2a76b9719d911017c592"',
      })
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
      });
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    try {
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite",
      });

      await waitForReport(queue, report.id);

      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
      expect(queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          message: "Download complete.",
        }),
      );
    } finally {
      fsMock.syncFailPaths.delete(root);
      await rm(join(root, "file.txt"), { force: true });
      await rm(root, { recursive: true, force: true });
    }
  });
});

function makeAdapter(overrides: Partial<S3Adapter> = {}): S3Adapter {
  return {
    bundle: vi.fn(),
    ...overrides,
  } as unknown as S3Adapter;
}

function makeLogger(): Logger {
  return {
    warn: vi.fn(),
  } as unknown as Logger;
}

async function waitForReport(
  queue: OperationQueue,
  id: string,
  maxAttempts = 1_000,
): Promise<void> {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const report = queue.reports.find((item): item is OperationReport => item.id === id);
    if (report && ["succeeded", "failed", "canceled", "skipped"].includes(report.status)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error("Operation report did not finish.");
}
