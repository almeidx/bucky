/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, open, realpath, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import { verifyDownload } from "./operationQueueDownloadIntegrity.js";
import type { DownloadIntegrityMetadata } from "../../shared/modelIntegrity.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  makePartialRegistry,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { partialFileIdentity, removeOwnedPartialFile } from "../storage/ownedPartialFile.js";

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
    name: "downloads through a part file and records completion with an opaque ETag",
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
    name: "verifies full-object SHA256 independently of the ETag",
    head: {
      ContentLength: 5,
      ETag: ETAG_ZEROS,
      ChecksumType: "FULL_OBJECT",
      ChecksumSHA256: "LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=",
    },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "verifies S3 additional CRC32C checksums before accepting downloads",
    head: {
      ContentLength: 5,
      ETag: ETAG_ZEROS,
      ChecksumType: "FULL_OBJECT",
      ChecksumCRC32C: "mnG7TA==",
    },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "verifies S3 additional CRC32 checksums before accepting downloads",
    head: {
      ContentLength: 5,
      ETag: ETAG_ZEROS,
      ChecksumType: "FULL_OBJECT",
      ChecksumCRC32: "NhCmhg==",
    },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "verifies S3 full-object SHA1 checksums before accepting downloads",
    head: {
      ContentLength: 5,
      ChecksumType: "FULL_OBJECT",
      ChecksumSHA1: "qvTGHdzF6KLavt4PO0gs2a6pQ00=",
    },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "accepts a valid single-part multipart CRC32 composite checksum",
    head: { ContentLength: 5, ChecksumType: "COMPOSITE", ChecksumCRC32: "FKTmaw==-1" },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  ...[
    { ChecksumSHA1: "a0+JpU4tJ+zX6NoFtKuP2dHYsRk=-1" },
    { ChecksumSHA256: "lZXJ35AHUUjrBoYDZd8zWEt1v/eCpRDGzUiDpBmDPVA=-1" },
    { ChecksumSHA256: "lZXJ35AHUUjrBoYDZd8zWEt1v/eCpRDGzUiDpBmDPVA=" },
  ].map((checksum) => ({
    name: `accepts composite checksum metadata ${JSON.stringify(checksum)}`,
    head: { ContentLength: 5, ChecksumType: "COMPOSITE", ...checksum },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  })),
  {
    name: "does not guess checksum provenance when the type is absent",
    head: { ContentLength: 5, ChecksumSHA1: "AAAAAAAAAAAAAAAAAAAAAAAAAAA=" },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "accepts opaque SSE-KMS ETags that look like MD5",
    head: { ContentLength: 5, ETag: ETAG_ZEROS, ServerSideEncryption: "aws:kms" },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  ...[
    {},
    { ServerSideEncryption: "AES256" },
    { ServerSideEncryption: "aws:kms:dsse" },
    { SSECustomerAlgorithm: "AES256" },
  ].map((encryption) => ({
    name: `does not infer MD5 from ETag shape with encryption ${JSON.stringify(encryption)}`,
    head: { ContentLength: 5, ETag: ETAG_ZEROS, ...encryption },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  })),
  {
    name: "accepts an unsupported full-object checksum without treating the ETag as MD5",
    head: {
      ContentLength: 5,
      ChecksumType: "FULL_OBJECT",
      ChecksumCRC64NVME: "AAAAAAAAAAA=",
      ETag: ETAG_ZEROS,
    },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "accepts checksum metadata with an unknown type",
    head: {
      ContentLength: 5,
      ChecksumType: "FUTURE_TYPE",
      ChecksumSHA256: "lZXJ35AHUUjrBoYDZd8zWEt1v/eCpRDGzUiDpBmDPVA=",
    },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "ignores malformed provider integrity headers",
    head: { ContentLength: 5, ETag: 123, ChecksumSHA256: 456 },
    transfer: { bytesDone: 5, bytesTotal: 5 },
  },
  {
    name: "accepts downloads when provider checksum headers are blank",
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
    head: {
      ContentLength: 5,
      ChecksumType: "FULL_OBJECT",
      ChecksumSHA1: "AAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    },
    transfer: { message: expect.stringContaining("sha1 checksum") },
    partRetained: false,
    unregistered: true,
  },
  ...[
    {
      algorithm: "sha256",
      checksum: { ChecksumSHA256: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" },
    },
    { algorithm: "crc32", checksum: { ChecksumCRC32: "AAAAAA==" } },
    { algorithm: "crc32c", checksum: { ChecksumCRC32C: "AAAAAA==" } },
    {
      algorithm: "crc32 with a matching SHA256",
      checksum: {
        ChecksumSHA256: "LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=",
        ChecksumCRC32: "AAAAAA==",
      },
    },
  ].map(({ algorithm, checksum }) => ({
    name: `rejects a corrupted full-object ${algorithm} digest and removes the part file`,
    head: { ContentLength: 5, ChecksumType: "FULL_OBJECT", ...checksum },
    transfer: { message: expect.stringContaining(`${algorithm.split(" ")[0]} checksum`) },
    partRetained: false,
    unregistered: true,
  })),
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
  it.each([
    { checksumType: "FULL_OBJECT", partial: "hel", body: "lo", succeeded: true },
    { checksumType: "FULL_OBJECT", partial: "hel", body: "la", succeeded: false },
    { checksumType: "FULL_OBJECT", partial: "bad", body: "lo", succeeded: false },
    { checksumType: "COMPOSITE", partial: "hel", body: "lo", succeeded: true },
  ])(
    "validates the assembled file after resuming $checksumType with $partial + $body",
    async ({ checksumType, partial, body, succeeded }) => {
      const head = {
        ContentLength: 5,
        ETag: '"opaque-version"',
        ChecksumType: checksumType,
        ChecksumSHA256:
          checksumType === "FULL_OBJECT"
            ? "LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ="
            : "lZXJ35AHUUjrBoYDZd8zWEt1v/eCpRDGzUiDpBmDPVA=-1",
      };
      await runDownload({ head, body: () => Readable.from([partial]) }, async (context) => {
        expect(context.queue.transfers[0]?.status).toBe("failed");
        expect(await readFile(context.partPath, "utf8")).toBe(partial);
        context.send.mockResolvedValueOnce(head).mockResolvedValueOnce({
          Body: Readable.from([body]),
          ContentLength: 2,
          // GET metadata for a range must not replace the whole-object HEAD metadata.
          ChecksumType: "COMPOSITE",
          ChecksumSHA256: "range-checksum",
        });

        const report = await context.queue.retryTransfer(context.queue.transfers[0]!.id);
        await waitForReport(context.queue, report.id);

        expect(context.send.mock.calls[3]?.[0]?.input).toMatchObject({
          Range: "bytes=3-",
          IfMatch: head.ETag,
        });
        expect(context.queue.transfers[0]?.status).toBe(succeeded ? "succeeded" : "failed");
        expect(await pathExists(context.partPath)).toBe(false);
        expect(await pathExists(context.destination)).toBe(succeeded);
        expect(await readFile(context.destination, "utf8").catch(() => undefined)).toBe(
          succeeded ? "hello" : undefined,
        );
        expect(context.queue.transfers[0]?.message).toBe(
          succeeded ? "Download complete." : "Downloaded file failed sha256 checksum verification.",
        );
      });
    },
  );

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

interface VerificationCase {
  name: string;
  metadata: DownloadIntegrityMetadata;
  result: "checksum" | "length-only";
}

const verificationCases: VerificationCase[] = [
  {
    name: "supported full-object checksums",
    metadata: {
      checksumType: "FULL_OBJECT",
      checksum: {
        sha256: "LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=",
        sha1: "qvTGHdzF6KLavt4PO0gs2a6pQ00=",
        crc32c: "mnG7TA==",
        crc32: "NhCmhg==",
      },
    },
    result: "checksum",
  },
  ...[
    {},
    { checksumType: "FULL_OBJECT" },
    { checksumType: "FULL_OBJECT", checksum: {} },
    { checksumType: "FULL_OBJECT", checksum: { unknown: "anything" } },
    { checksumType: "FULL_OBJECT", checksum: { crc64nvme: "AAAAAAAAAAA=" } },
    { checksumType: "FULL_OBJECT", checksum: { sha256: "not-base64" } },
    { checksumType: "FULL_OBJECT", checksum: { crc32: "NhCmhj==" } },
    { checksumType: "FULL_OBJECT", checksum: { crc32c: "mnG7TB==" } },
    {
      checksumType: "FULL_OBJECT",
      checksum: { sha256: "lZXJ35AHUUjrBoYDZd8zWEt1v/eCpRDGzUiDpBmDPVA=-1" },
    },
    { checksumType: "COMPOSITE", checksum: { crc32: "FKTmaw==-1" } },
    { checksumType: "FUTURE_TYPE", checksum: { crc32: "NhCmhg==" } },
    { checksum: { crc32: "NhCmhg==" } },
  ].map((metadata): VerificationCase => ({
    name: `unverifiable metadata ${JSON.stringify(metadata)}`,
    metadata,
    result: "length-only",
  })),
];

describe("download verification results", () => {
  it("verifies the retained file and preserves a replacement path during checksum rejection", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-verification-ownership-"));
    const stagingPath = join(root, "owned-staging-file");
    try {
      const file = await open(stagingPath, "wx+", 0o600);
      try {
        await file.writeFile("wrong");
        const ownedPart = partialFileIdentity(stagingPath, await file.stat({ bigint: true }));
        await rename(stagingPath, join(root, "retained-original"));
        await writeFile(stagingPath, "hello");
        const discard = vi.fn(async () => {
          await removeOwnedPartialFile(ownedPart);
        });

        await expect(
          verifyDownload(
            file,
            5,
            {
              checksumType: "FULL_OBJECT",
              checksum: { sha256: "LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=" },
            },
            discard,
          ),
        ).rejects.toThrow("Downloaded file failed sha256 checksum verification.");

        expect(discard).toHaveBeenCalledOnce();
        expect(await readFile(stagingPath, "utf8")).toBe("hello");
        expect(await readFile(join(root, "retained-original"), "utf8")).toBe("wrong");
      } finally {
        await file.close();
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it.each(verificationCases)(
    "reports the validation performed for $name",
    async ({ metadata, result }) => {
      const root = await mkdtemp(join(tmpdir(), "bucky-verification-result-"));
      // Verification uses the supplied owned handle, including repeated digest reads.
      const stagingPath = join(root, "owned-staging-file");
      try {
        const file = await open(stagingPath, "wx+", 0o600);
        const discard = vi.fn(async () => undefined);
        try {
          await file.writeFile("hello");
          await expect(verifyDownload(file, 5, metadata, discard)).resolves.toBe(result);
          expect(discard).not.toHaveBeenCalled();
          expect(await readFile(stagingPath, "utf8")).toBe("hello");
        } finally {
          await file.close();
        }
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
  );
});
