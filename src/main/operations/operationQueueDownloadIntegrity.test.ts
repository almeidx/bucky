/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, realpath, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  makePartialRegistry,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

const MD5_HELLO = '"5d41402abc4b2a76b9719d911017c592"';
const ETAG_ZEROS = '"00000000000000000000000000000000"';

type Registry = ReturnType<typeof makePartialRegistry>;

interface DownloadContext {
  root: string;
  key: string;
  destination: string;
  partPath: string;
  queue: OperationQueue;
  registry: Registry;
  send: ReturnType<typeof vi.fn>;
}

interface DownloadCase {
  head: Record<string, unknown>;
  key?: string;
  body?: () => unknown;
  omitBody?: boolean;
  getError?: string;
  registry?: () => Registry;
}

function failingRegistry(): Registry {
  return {
    register: vi.fn(async () => {
      throw new Error("registry write failed");
    }),
    unregister: vi.fn(async () => {
      throw new Error("registry cleanup failed");
    }),
  };
}

function rejectUnregisterOnceRegistry(): Registry {
  const registry = makePartialRegistry();
  vi.mocked(registry.unregister).mockRejectedValueOnce(new Error("registry cleanup failed"));
  return registry;
}

function unregisteredPaths(registry: Registry): unknown[] {
  return vi.mocked(registry.unregister).mock.calls.map((call) => call[0].path);
}

async function pathExists(path: string): Promise<boolean> {
  return await stat(path).then(
    () => true,
    () => false,
  );
}

async function runDownload(
  scenario: DownloadCase,
  assert: (context: DownloadContext) => Promise<void>,
): Promise<void> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-integrity-")));
  const key = scenario.key ?? "hello.txt";
  const send = vi.fn().mockResolvedValueOnce(scenario.head);
  if (scenario.getError) {
    send.mockRejectedValueOnce(new Error(scenario.getError));
  } else if (scenario.omitBody) {
    send.mockResolvedValueOnce({});
  } else {
    send.mockResolvedValueOnce({ Body: scenario.body?.() ?? Readable.from(["hello"]) });
  }
  const adapter = makeAdapter({
    bundle: vi.fn(async () => ({
      client: { send },
      connection: {},
      secret: {},
    })) as unknown as S3Adapter["bundle"],
  });
  const registry = (scenario.registry ?? makePartialRegistry)();
  const queue = new OperationQueue(adapter, makeLogger(), registry);
  try {
    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: [key],
      prefixes: [],
      destination: root,
      conflictPolicy: "overwrite",
    });

    await waitForReport(queue, report.id);

    await assert({
      root,
      key,
      destination: join(root, basename(key)),
      partPath: vi.mocked(registry.register).mock.calls[0]![0].path,
      queue,
      registry,
      send,
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

interface SuccessCase extends DownloadCase {
  name: string;
  transfer: Record<string, unknown>;
}

const successCases: SuccessCase[] = [
  {
    name: "verifies MD5 ETags through a part file and records completion",
    key: "folder/hello.txt",
    head: { ContentLength: 5, ETag: MD5_HELLO },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "treats malformed provider content length as an unknown total",
    head: { ContentLength: "5" },
    transfer: { bytesDone: 5, bytesTotal: undefined },
  },
  {
    name: "prefers S3 additional SHA256 checksums over ETag verification",
    head: {
      ContentLength: 5,
      ETag: ETAG_ZEROS,
      ChecksumSHA256: "LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=",
    },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "verifies S3 additional CRC32C checksums before accepting downloads",
    head: { ContentLength: 5, ETag: ETAG_ZEROS, ChecksumCRC32C: "mnG7TA==" },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "verifies S3 additional CRC32 checksums before accepting downloads",
    head: { ContentLength: 5, ETag: ETAG_ZEROS, ChecksumCRC32: "NhCmhg==" },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "ignores malformed provider integrity headers",
    head: { ContentLength: 5, ETag: 123, ChecksumSHA256: 456 },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "falls back to ETag verification when provider checksum headers are blank",
    head: { ContentLength: 5, ETag: MD5_HELLO, ChecksumSHA256: " \t " },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
];

interface FailureCase extends DownloadCase {
  name: string;
  transfer: Record<string, unknown>;
  partRetained: boolean;
  unregistered: boolean;
}

const failureCases: FailureCase[] = [
  {
    name: "fails truncated downloads when received bytes do not match Content-Length",
    head: { ContentLength: 5 },
    body: () => Readable.from(["hel"]),
    transfer: {
      message: "Downloaded byte count 3 did not match expected 5.",
      bytesDone: 3,
    },
    partRetained: true,
    unregistered: false,
  },
  {
    name: "fails downloads with mismatched S3 additional checksums",
    head: { ContentLength: 5, ChecksumSHA1: "AAAAAAAAAAAAAAAAAAAAAAAAAAA=" },
    transfer: { message: expect.stringContaining("sha1 checksum") },
    partRetained: false,
    unregistered: true,
  },
  {
    name: "fails downloads with mismatched single-part MD5 ETags",
    head: { ContentLength: 5, ETag: ETAG_ZEROS },
    transfer: { message: expect.stringContaining("single-part MD5 ETag") },
    partRetained: false,
    unregistered: true,
  },
  {
    name: "fails downloads safely when the provider returns no readable body",
    key: "broken.txt",
    head: { ContentLength: 5, ETag: MD5_HELLO },
    omitBody: true,
    transfer: { message: "Provider did not return a readable object body." },
    partRetained: false,
    unregistered: true,
  },
  {
    name: "fails downloads safely when provider bodies yield unsupported chunks",
    key: "bad-chunk.txt",
    head: { ContentLength: 1 },
    body: () => [{ unexpected: true }],
    transfer: { message: "Provider returned unsupported object body chunk." },
    partRetained: false,
    unregistered: true,
  },
  {
    name: "unregisters missing failed-download part paths when cleanup registry rejects",
    key: "missing-part.txt",
    head: { ContentLength: 5 },
    getError: "provider read failed",
    registry: rejectUnregisterOnceRegistry,
    transfer: { message: "provider read failed" },
    partRetained: false,
    unregistered: true,
  },
];

describe("operationQueue download integrity", () => {
  it("removes a newly allocated stage and stops before provider GET when ownership cannot be persisted", async () => {
    await runDownload(
      { head: { ContentLength: 5, ETag: MD5_HELLO }, registry: failingRegistry },
      async (context) => {
        expect(context.queue.transfers[0]).toEqual(
          expect.objectContaining({ status: "failed", message: "registry write failed" }),
        );
        expect(context.send).toHaveBeenCalledTimes(1);
        expect(await pathExists(context.destination)).toBe(false);
        expect(await pathExists(context.partPath)).toBe(false);
      },
    );
  });

  it.each(successCases)("$name", async (scenario) => {
    await runDownload(scenario, async (context) => {
      expect(await readFile(context.destination, "utf8")).toBe("hello");
      expect(context.send.mock.calls[0]?.[0]?.input.ChecksumMode).toBe("ENABLED");
      expect(context.registry.register).toHaveBeenCalledWith(
        expect.objectContaining({ path: context.partPath }),
      );
      expect(context.registry.unregister).toHaveBeenCalledWith(
        expect.objectContaining({ path: context.partPath }),
      );
      expect(context.queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "succeeded",
          message: "Download complete.",
          ...scenario.transfer,
        }),
      );
      expect(context.queue.reports[0]).toEqual(
        expect.objectContaining({ status: "succeeded", succeeded: 1 }),
      );
      expect(context.queue.reports[0]?.summary).toContain("1 succeeded");
    });
  });

  it.each(failureCases)("$name", async (scenario) => {
    await runDownload(scenario, async (context) => {
      expect(context.queue.transfers[0]).toEqual(
        expect.objectContaining({
          status: "failed",
          destination: context.destination,
          ...scenario.transfer,
        }),
      );
      expect(context.queue.reports[0]).toEqual(
        expect.objectContaining({ status: "failed", failed: 1 }),
      );
      expect(await pathExists(context.destination)).toBe(false);
      expect(await pathExists(context.partPath)).toBe(scenario.partRetained);
      expect(context.registry.register).toHaveBeenCalledWith(
        expect.objectContaining({ path: context.partPath }),
      );
      expect(unregisteredPaths(context.registry)).toEqual(
        scenario.unregistered ? [context.partPath] : [],
      );
    });
  });
});
