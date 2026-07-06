/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

interface ProviderBodyCase {
  body: unknown;
  key: string;
}

describe("operationQueue download provider body success operation", () => {
  it("downloads provider web streams, byte views, iterable objects, blobs, and raw bodies", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-body-shapes-"));
    const cases = providerBodyCases();
    const send = vi.fn();
    for (const item of cases) {
      send
        .mockResolvedValueOnce({
          ContentLength: 5,
          ETag: '"5d41402abc4b2a76b9719d911017c592"',
        })
        .mockResolvedValueOnce({
          Body: item.body,
        });
    }
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(adapter, makeLogger(), registry);
    try {
      for (const item of cases) {
        const report = await queue.startDownload({
          connectionId,
          bucket: "bucket",
          keys: [item.key],
          prefixes: [],
          destination: root,
          conflictPolicy: "overwrite",
        });
        await waitForReport(queue, report.id);
      }

      for (const item of cases) {
        expect(await readFile(join(root, item.key), "utf8")).toBe("hello");
      }
      expect(queue.transfers.map((transfer) => transfer.status)).toEqual(
        Array.from({ length: cases.length }, () => "succeeded"),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

function providerBodyCases(): ProviderBodyCase[] {
  const arrayBufferBody = new TextEncoder().encode("hello").buffer;
  const dataViewBytes = new TextEncoder().encode("hello");
  const dataViewBody = new DataView(
    dataViewBytes.buffer,
    dataViewBytes.byteOffset,
    dataViewBytes.byteLength,
  );
  const asyncIterableBody = (async function* () {
    yield new TextEncoder().encode("he").buffer;
    const bytes = new TextEncoder().encode("llo");
    yield new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  })();
  const syncBytes = new TextEncoder().encode("he");
  const syncIterableBody = [
    new DataView(syncBytes.buffer, syncBytes.byteOffset, syncBytes.byteLength),
    "llo",
  ];

  return [
    {
      key: "web.txt",
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(Buffer.from("hello"));
          controller.close();
        },
      }),
    },
    { key: "bytes.txt", body: Uint8Array.from(Buffer.from("hello")) },
    { key: "buffer.txt", body: Buffer.from("hello") },
    { key: "array-buffer.txt", body: arrayBufferBody },
    { key: "data-view.txt", body: dataViewBody },
    { key: "async-iterable.txt", body: asyncIterableBody },
    { key: "sync-iterable.txt", body: syncIterableBody },
    { key: "callable-async-iterable.txt", body: callableAsyncIterableBody() },
    { key: "callable-sync-iterable.txt", body: callableSyncIterableBody() },
    { key: "blob.txt", body: new Blob(["hello"]) },
    { key: "string.txt", body: "hello" },
  ];
}

function callableAsyncIterableBody(): unknown {
  return Object.assign(
    function callableAsyncIterableBody() {
      return undefined;
    },
    {
      async *[Symbol.asyncIterator]() {
        yield Buffer.from("he");
        yield Buffer.from("llo");
      },
    },
  );
}

function callableSyncIterableBody(): unknown {
  return Object.assign(
    function callableSyncIterableBody() {
      return undefined;
    },
    {
      *[Symbol.iterator]() {
        yield Buffer.from("he");
        yield "llo";
      },
    },
  );
}
