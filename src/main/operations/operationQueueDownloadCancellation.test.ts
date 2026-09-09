/* oxlint-disable vitest/require-mock-type-parameters */
import {
  mkdir,
  mkdtemp,
  realpath,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { connectionConcurrency } from "../../shared/modelDefaults.js";
import type { OperationId, OperationReport, TransferId } from "../../shared/types.js";
import type { Logger } from "../logging/logger.js";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  failingReadable,
  hangingReadable,
  makeAdapter,
  makeLogger,
  makePartialRegistry,
  waitForCondition,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

type Deferred = PromiseWithResolvers<void>;

const roots: string[] = [];
const gates: Deferred[] = [];

afterEach(async () => {
  for (const pending of gates.splice(0)) {
    pending.resolve();
  }
  for (const root of roots.splice(0)) {
    await rm(root, { recursive: true, force: true });
  }
});

async function makeRoot(): Promise<string> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-cancel-")));
  roots.push(root);
  return root;
}

function gate(): Deferred {
  const pending = Promise.withResolvers<void>();
  gates.push(pending);
  return pending;
}

function bundling(send: unknown): Partial<S3Adapter> {
  return {
    bundle: vi.fn(async () => ({
      client: { send },
      connection: {},
      secret: {},
    })) as unknown as S3Adapter["bundle"],
  };
}

async function startDownload(
  queue: OperationQueue,
  root: string,
  request: { keys?: string[]; prefixes?: string[] },
): Promise<OperationReport> {
  return await queue.startDownload({
    connectionId,
    bucket: "bucket",
    keys: request.keys ?? [],
    prefixes: request.prefixes ?? [],
    destination: root,
    conflictPolicy: "overwrite",
  });
}

function cancelOnRunning(queue: OperationQueue, isReady: () => boolean): void {
  let canceled = false;
  queue.onChange(() => {
    const report = queue.reports.find((item) => item.kind === "download");
    if (!canceled && report?.status === "running" && isReady()) {
      canceled = true;
      queue.cancelOperation(report.id);
    }
  });
}

describe("operationQueue download cancellation", () => {
  it.each([
    {
      name: "stops running downloads when provider head requests ignore abort",
      gatedCall: 1,
      expectedSendCalls: 1,
    },
    {
      name: "stops running downloads when provider get requests ignore abort",
      gatedCall: 2,
      expectedSendCalls: 2,
    },
  ])("$name", async ({ gatedCall, expectedSendCalls }) => {
    const root = await makeRoot();
    const release = gate();
    const send = vi.fn(async () => {
      const callIndex = send.mock.calls.length;
      if (callIndex === gatedCall) {
        await release.promise;
      }
      return callIndex === 1 ? { ContentLength: 5 } : { Body: Readable.from("hello") };
    });
    const queue = new OperationQueue(makeAdapter(bundling(send)), makeLogger());
    const report = await startDownload(queue, root, { keys: ["file.txt"] });

    await waitForCondition(() =>
      gatedCall === 1 ? queue.transfers[0]?.status === "running" : send.mock.calls.length === 2,
    );
    const transfer = queue.transfers[0]!;
    queue.cancelTransfer(transfer.id);
    release.resolve();
    await waitForReport(queue, report.id);

    expect(send).toHaveBeenCalledTimes(expectedSendCalls);
    expect(transfer.status).toBe("canceled");
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: 1,
        details: [expect.objectContaining({ key: "file.txt", status: "canceled" })],
      }),
    );
    await expect(stat(join(root, "file.txt"))).rejects.toThrow("ENOENT");
    expect(await readdir(root)).toEqual([]);
  });

  it("cancels direct downloads from running notification before queueing keys", async () => {
    const root = await makeRoot();
    const adapter = makeAdapter({
      bundle: vi.fn(async () => {
        throw new Error("provider bundle should not start after cancellation");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    cancelOnRunning(queue, () => true);

    const report = await startDownload(queue, root, { keys: ["first.txt", "second.txt"] });
    await waitForReport(queue, report.id);

    expect(adapter.bundle).not.toHaveBeenCalled();
    expect(queue.transfers).toEqual([]);
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        canceled: 0,
        details: [],
      }),
    );
  });

  it("skips recursive download prefix listing after direct key cancellation", async () => {
    const root = await makeRoot();
    const adapter = makeAdapter({
      bundle: vi.fn(async () => {
        throw new Error("provider bundle should not start after cancellation");
      }),
      listObjectsRecursive: vi.fn(() => {
        throw new Error("prefix listing should not start after cancellation");
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    cancelOnRunning(queue, () => queue.transfers.length === 1);

    const report = await startDownload(queue, root, {
      keys: ["direct.txt"],
      prefixes: ["prefix/"],
    });
    await waitForReport(queue, report.id);

    expect(adapter.bundle).not.toHaveBeenCalled();
    expect(adapter.listObjectsRecursive).not.toHaveBeenCalled();
    expect(queue.transfers).toEqual([
      expect.objectContaining({
        key: "direct.txt",
        status: "canceled",
        message: "Canceled before download started.",
      }),
    ]);
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        succeeded: 0,
        failed: 0,
        canceled: 1,
        details: [
          expect.objectContaining({
            key: "direct.txt",
            status: "canceled",
            message: "Canceled before download started.",
          }),
        ],
      }),
    );
  });

  it("stops recursive prefix downloads when the operation is canceled", async () => {
    const root = await makeRoot();
    const continueListing = gate();
    const send = vi.fn(async (command: { constructor: { name: string } }) =>
      command.constructor.name === "GetObjectCommand"
        ? { Body: Readable.from(["hello"]) }
        : { ContentLength: 5 },
    );
    const adapter = makeAdapter({
      ...bundling(send),
      listObjectsRecursive: vi.fn(async function* () {
        yield { key: "prefix/a.txt" };
        await continueListing.promise;
        yield { key: "prefix/b.txt" };
      }),
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const report = await startDownload(queue, root, { prefixes: ["prefix/"] });

    await waitForCondition(() => queue.transfers.length === 1);
    queue.cancelOperation(report.id);
    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports[0]).toEqual(expect.objectContaining({ status: "canceled" }));
    expect(queue.transfers).toHaveLength(1);
    expect(
      send.mock.calls.some(
        ([command]) => (command as { input?: { Key?: string } }).input?.Key === "prefix/b.txt",
      ),
    ).toBe(false);
  });

  it("reports recursive listing abort errors as canceled after operation cancellation", async () => {
    const root = await makeRoot();
    const continueListing = gate();
    const warn = vi.fn(async () => undefined);
    const adapter = makeAdapter({
      listObjectsRecursive: vi.fn(
        () =>
          ({
            [Symbol.asyncIterator]() {
              return this;
            },
            async next() {
              await continueListing.promise;
              throw new Error("provider observed abort");
            },
          }) as AsyncIterableIterator<{ key: string }>,
      ) as unknown as S3Adapter["listObjectsRecursive"],
    });
    const queue = new OperationQueue(adapter, { warn } as unknown as Logger);
    const report = await startDownload(queue, root, { prefixes: ["prefix/"] });

    await waitForCondition(() => queue.reports[0]?.status === "running");
    queue.cancelOperation(report.id);
    continueListing.resolve();
    await waitForReport(queue, report.id);

    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        failed: 0,
        canceled: 0,
        summary: "download canceled: 0 succeeded, 0 failed, 0 canceled, 0 skipped.",
      }),
    );
    expect(warn).not.toHaveBeenCalled();
    expect(queue.transfers).toHaveLength(0);
  });

  it.each([
    {
      name: "cancels queued downloads before they start",
      keyPrefix: "file",
      cancel: (queue: OperationQueue, transferId: TransferId, _reportId: OperationId) => {
        queue.cancelTransfer(transferId);
      },
    },
    {
      name: "cancels queued downloads through operation cancellation before provider reads",
      keyPrefix: "operation-file",
      cancel: (queue: OperationQueue, _transferId: TransferId, reportId: OperationId) => {
        queue.cancelOperation(reportId);
      },
    },
  ])("$name", async ({ keyPrefix, cancel }) => {
    const root = await makeRoot();
    const held = gate();
    const send = vi.fn(async (command: { constructor: { name: string } }) => {
      if (command.constructor.name === "GetObjectCommand") {
        await held.promise;
        return { Body: Readable.from(["hello"]) };
      }
      return { ContentLength: 5 };
    });
    const queue = new OperationQueue(makeAdapter(bundling(send)), makeLogger());
    const keys = Array.from(
      { length: connectionConcurrency() + 1 },
      (_item, index) => `${keyPrefix}-${index}.txt`,
    );
    const report = await startDownload(queue, root, { keys });

    await waitForCondition(() => queue.transfers.some((item) => item.status === "queued"));
    const queued = queue.transfers.find((item) => item.status === "queued")!;
    cancel(queue, queued.id, report.id);
    const canceledSnapshot = {
      status: queued.status,
      message: queued.message,
      completedAt: queued.completedAt,
    };
    expect(canceledSnapshot.completedAt).toBeDefined();
    held.resolve();
    await waitForReport(queue, report.id);

    expect({
      status: queued.status,
      message: queued.message,
      completedAt: queued.completedAt,
    }).toEqual(canceledSnapshot);
    expect(queued.status).toBe("canceled");
    expect(
      send.mock.calls.some(
        ([command]) => (command as { input?: { Key?: string } }).input?.Key === queued.key,
      ),
    ).toBe(false);
    expect(queue.reports.find((item) => item.id === report.id)).toEqual(
      expect.objectContaining({
        status: "canceled",
        canceled: expect.any(Number),
      }),
    );
    expect(queue.reports.find((item) => item.id === report.id)?.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: queued.key,
          status: "canceled",
          message: "Canceled before download started.",
        }),
      ]),
    );
  });

  it.each([
    {
      name: "deletes canceled download part files",
      registry: makePartialRegistry,
    },
    {
      name: "deletes canceled download part files even when partial registry cleanup fails",
      registry: () => ({
        register: vi.fn(async () => undefined),
        unregister: vi.fn(async () => {
          throw new Error("registry cleanup failed");
        }),
      }),
    },
  ])("$name", async ({ registry: makeRegistry }) => {
    const root = await makeRoot();
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const registry: ReturnType<typeof makePartialRegistry> = makeRegistry();
    const queue = new OperationQueue(makeAdapter(bundling(send)), makeLogger(), registry);
    const report = await startDownload(queue, root, { keys: ["file.txt"] });

    await waitForCondition(() => (queue.transfers[0]?.bytesDone ?? 0) >= 3);
    const transfer = queue.transfers[0]!;
    const partPath = vi.mocked(registry.register).mock.calls[0]![0].path;
    await writeFile(join(root, "file.txt.part"), "unrelated");
    queue.cancelTransfer(transfer.id);
    await waitForReport(queue, report.id);

    expect(transfer.status).toBe("canceled");
    expect(registry.unregister).toHaveBeenCalledWith(expect.objectContaining({ path: partPath }));
    await expect(stat(partPath)).rejects.toThrow("ENOENT");
    expect(await readFile(join(root, "file.txt.part"), "utf8")).toBe("unrelated");
  });

  it("preserves a replacement staging file when its running transfer is canceled", async () => {
    const root = await makeRoot();
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(makeAdapter(bundling(send)), makeLogger(), registry);
    const report = await startDownload(queue, root, { keys: ["file.txt"] });
    await waitForCondition(() => (queue.transfers[0]?.bytesDone ?? 0) >= 3);
    const partPath = vi.mocked(registry.register).mock.calls[0]![0].path;
    await rename(partPath, join(root, "original"));
    await writeFile(partPath, "unrelated");

    queue.cancelTransfer(queue.transfers[0]!.id);
    await waitForReport(queue, report.id);
    await queue.shutdown();

    expect(queue.transfers[0]?.status).toBe("canceled");
    expect(await readFile(partPath, "utf8")).toBe("unrelated");
    expect(await readFile(join(root, "original"), "utf8")).toBe("hel");
    await expect(stat(join(root, "file.txt"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("cleans active running download part files on shutdown", async () => {
    const root = await makeRoot();
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: hangingReadable() });
    const registry = makePartialRegistry();
    const queue = new OperationQueue(makeAdapter(bundling(send)), makeLogger(), registry);
    await startDownload(queue, root, { keys: ["file.txt"] });

    await waitForCondition(() => (queue.transfers[0]?.bytesDone ?? 0) >= 3);
    const partPath = vi.mocked(registry.register).mock.calls[0]![0].path;
    await expect(stat(partPath)).resolves.toBeDefined();

    await queue.shutdown();

    await expect(stat(partPath)).rejects.toThrow("ENOENT");
    expect(registry.unregister).toHaveBeenCalledWith(expect.objectContaining({ path: partPath }));
  });

  it("cleans failed download part files on shutdown", async () => {
    const root = await makeRoot();
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ContentLength: 5 })
      .mockResolvedValueOnce({ Body: failingReadable() });
    const registry: ReturnType<typeof makePartialRegistry> = {
      register: vi.fn(async () => undefined),
      unregister: vi.fn(async () => {
        throw new Error("registry cleanup failed");
      }),
    };
    const logger = makeLogger();
    const queue = new OperationQueue(makeAdapter(bundling(send)), logger, registry);
    const report = await startDownload(queue, root, { keys: ["file.txt"] });
    await waitForReport(queue, report.id);

    expect(queue.transfers[0]?.status).toBe("failed");
    const partPath = vi.mocked(registry.register).mock.calls[0]![0].path;
    await expect(stat(partPath)).resolves.toBeDefined();

    expect(await queue.cleanupIncompletePartFiles()).toBe(1);

    await expect(stat(partPath)).rejects.toThrow("ENOENT");
    expect(registry.unregister).toHaveBeenCalledWith(expect.objectContaining({ path: partPath }));
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it("does not derive staging ownership from a restored transfer destination", async () => {
    const root = await makeRoot();
    const registry = makePartialRegistry();
    vi.mocked(registry.unregister).mockRejectedValueOnce(new Error("registry cleanup failed"));
    const logger = makeLogger();
    const queue = new OperationQueue(makeAdapter(), logger, registry);
    const finalPath = join(root, "missing.txt");
    queue.transfers.push({
      id: "transfer_missing_part" as TransferId,
      operationId: "operation_missing_part" as OperationId,
      kind: "download",
      status: "failed",
      connectionId,
      bucket: "bucket",
      key: "missing.txt",
      destination: finalPath,
      bytesDone: 0,
      attempts: 1,
      message: "Failed.",
    });

    expect(await queue.cleanupIncompletePartFiles()).toBe(0);

    expect(registry.unregister).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it("preserves unowned legacy parts even when matching failed transfers exist", async () => {
    const root = await makeRoot();
    const registry = makePartialRegistry();
    const queue = new OperationQueue(makeAdapter(), makeLogger(), registry);
    await mkdir(join(root, "blocked.txt.part"));
    await writeFile(join(root, "regular.txt.part"), "unrelated");
    for (const key of ["blocked.txt", "regular.txt"]) {
      queue.transfers.push({
        id: `transfer_${key}` as TransferId,
        operationId: "operation_legacy" as OperationId,
        kind: "download",
        status: "failed",
        connectionId,
        bucket: "bucket",
        key,
        destination: join(root, key),
        bytesDone: 0,
        attempts: 1,
        message: "Failed.",
      });
    }

    expect(await queue.cleanupIncompletePartFiles()).toBe(0);
    expect((await stat(join(root, "blocked.txt.part"))).isDirectory()).toBe(true);
    expect(await readFile(join(root, "regular.txt.part"), "utf8")).toBe("unrelated");
    expect(registry.unregister).not.toHaveBeenCalled();
  });

  it("preserves replacement files while cleaning other owned failed downloads", async () => {
    const root = await makeRoot();
    const send = vi.fn(async (command: { constructor: { name: string } }) =>
      command.constructor.name === "GetObjectCommand"
        ? { Body: failingReadable() }
        : { ContentLength: 5 },
    );
    const registry = makePartialRegistry();
    const queue = new OperationQueue(makeAdapter(bundling(send)), makeLogger(), registry);
    const report = await startDownload(queue, root, { keys: ["first.txt", "second.txt"] });
    await waitForReport(queue, report.id);
    const [replaced, retained] = vi.mocked(registry.register).mock.calls.map(([part]) => part.path);
    expect(replaced).toBeDefined();
    expect(retained).toBeDefined();
    await rename(replaced!, join(root, "original"));
    await writeFile(replaced!, "unrelated");

    expect(await queue.cleanupIncompletePartFiles()).toBe(1);
    expect(await readFile(replaced!, "utf8")).toBe("unrelated");
    await expect(stat(retained!)).rejects.toThrow("ENOENT");
    expect(registry.unregister).toHaveBeenCalledWith(expect.objectContaining({ path: retained }));
  });
});
