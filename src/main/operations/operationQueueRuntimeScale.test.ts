import { mkdtemp, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OperationDetail, UploadRequest } from "../../shared/types.js";
import { OperationReportArchive } from "../reports/operationReportArchive.js";
import { normalizeOperationReport } from "../reports/reportPersistenceNormalization.js";
import { partialFileIdentity } from "../storage/ownedPartialFile.js";
import { OperationQueueRuntime } from "./operationQueueRuntime.js";
import { connectionId, makeAdapter, makeLogger } from "./operationQueueTestUtils.js";
import { runUploadOperation } from "./operationQueueUploadOperation.js";
import { createUploadOperationHost } from "./operationQueueTransferHosts.js";
import { waitForCondition } from "./operationQueueTestUtils.js";
import { createQueuedOperationReport } from "./operationQueueReportState.js";

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

async function harness(adapter = makeAdapter(), blockedHistory = false) {
  const root = await mkdtemp(join(tmpdir(), "bucky-scale-"));
  roots.push(root);
  const archive = new OperationReportArchive(join(root, "reports"));
  const historyDirectory = blockedHistory ? join(root, "blocked-history") : root;
  if (blockedHistory) await writeFile(historyDirectory, "Cannot create a directory here");
  const runtime = new OperationQueueRuntime({
    adapter,
    logger: makeLogger(),
    reportArchive: archive,
    historyDirectory,
    retryStarters: {
      startDelete: async () => createQueuedOperationReport("delete", "Retry"),
      startRename: async () => createQueuedOperationReport("rename", "Retry"),
      startTagEdit: async () => createQueuedOperationReport("tag-edit", "Retry"),
      startMetadataRewrite: async () => createQueuedOperationReport("metadata-rewrite", "Retry"),
    },
  });
  return { root, archive, runtime, ctx: runtime.hostContext() };
}

describe("operation queue resource bounds", () => {
  it("bounds terminal transfers and details while incrementally counting 5,000 results", async () => {
    const { runtime, ctx } = await harness();
    const report = ctx.createReport("upload", "Scale upload");
    ctx.markReportRunning(report);
    const request: UploadRequest = {
      connectionId,
      bucket: "bucket",
      prefix: "",
      paths: [],
      conflictPolicy: "overwrite",
    };
    const retryContext = ctx.uploadRetryContext!(report.id, request);
    ctx.operationContexts.set(report.id, retryContext);
    const statuses = ["succeeded", "failed", "canceled", "skipped"] as const;
    for (let index = 0; index < 5_000; index += 1) {
      const transfer = ctx.createTransfer(
        report.id,
        "upload",
        connectionId,
        "bucket",
        `key-${index}`,
      );
      ctx.uploadContexts.set(transfer.id, {
        request,
        item: { key: transfer.key, path: "/fixture", size: 10 },
      });
      ctx.setAbortController(transfer.id, new AbortController());
      transfer.bytesDone = 5;
      transfer.bytesTotal = 10;
      transfer.status = statuses[index % 4]!;
      ctx.deleteAbortController(transfer.id);
      ctx.addReportDetail(report, {
        key: transfer.key,
        status: transfer.status,
        message: "Result",
      });
      expect(ctx.transfers.length).toBeLessThanOrEqual(200);
      expect(ctx.uploadContexts.size).toBeLessThanOrEqual(200);
      expect(report.details.length).toBeLessThanOrEqual(20);
    }
    expect(ctx.transferByteProgress(report.id, "upload")).toEqual({ done: 25_000, total: 50_000 });
    // Old rows are no longer consulted to calculate byte progress.
    const reads = vi.fn<() => number>(() => {
      throw new Error("Historical scan");
    });
    Object.defineProperty(ctx.transfers.at(-1)!, "bytesDone", { get: reads });
    expect(ctx.transferByteProgress(report.id, "upload")).toEqual({ done: 25_000, total: 50_000 });
    expect(reads).not.toHaveBeenCalled();
    ctx.finishReport(report);
    expect(report).toMatchObject({
      itemCount: 5_000,
      succeeded: 1_250,
      failed: 1_250,
      canceled: 1_250,
      status: "failed",
      retryable: true,
      detailsArchived: true,
    });
    expect(report.summary).toContain("1250 skipped");
    const normalized = normalizeOperationReport(report, { preserveRetryable: true });
    expect(normalized).toMatchObject({
      itemCount: 5_000,
      failed: 1_250,
      retryable: true,
      detailsArchived: true,
    });
    let count = 0;
    for await (const detail of runtime.reportDetails(report.id)) {
      expect(detail.key).toBe(`key-${count++}`);
    }
    expect(count).toBe(5_000);
  });

  it("keeps active and canceling transfers, caps reports, and retains the latest completion", async () => {
    const { runtime, ctx } = await harness();
    const activeReport = ctx.createReport("download", "Still running");
    const active = ctx.createTransfer(
      activeReport.id,
      "download",
      connectionId,
      "bucket",
      "active",
    );
    active.status = "running";
    const canceling = ctx.createTransfer(
      activeReport.id,
      "download",
      connectionId,
      "bucket",
      "canceling",
    );
    canceling.status = "canceling";
    for (let index = 0; index < 250; index += 1) {
      const report = ctx.createReport("upload", "Done");
      const transfer = ctx.createTransfer(
        report.id,
        "upload",
        connectionId,
        "bucket",
        String(index),
      );
      transfer.status = "succeeded";
      ctx.addReportDetail(report, { key: String(index), status: "succeeded", message: "Done" });
      ctx.finishReport(report);
      expect(runtime.reports.length).toBeLessThanOrEqual(21);
    }
    expect(runtime.transfers).toHaveLength(202);
    expect(runtime.transfers).toContain(active);
    expect(runtime.transfers).toContain(canceling);
    active.status = "succeeded";
    canceling.status = "canceled";
    ctx.finishReport(activeReport);
    expect(runtime.reports).toHaveLength(20);
    expect(runtime.reports[0]).toBe(activeReport);
  });

  it("spools failed-upload retries without retaining attempted items and keeps exact keys", async () => {
    const { ctx } = await harness();
    const report = ctx.createReport("upload", "Failing uploads");
    const request: UploadRequest = {
      connectionId,
      bucket: "bucket",
      prefix: "",
      paths: [],
      conflictPolicy: "overwrite",
    };
    const retry = ctx.uploadRetryContext!(report.id, request);
    for (let index = 0; index < 2_000; index += 1) {
      retry.rememberFailedItem!({
        key: `token=secret-${index}`,
        path: `/fixture/${index}`,
        size: index,
      });
    }
    expect(retry.attemptedItems).toHaveLength(0);
    let count = 0;
    for await (const item of retry.failedItems!()) {
      expect(item.key).toBe(`token=secret-${count++}`);
    }
    expect(count).toBe(2_000);
  });

  it("cleans archived owned partials after eviction while preserving a replacement file", async () => {
    const { root, runtime, ctx } = await harness();
    const report = ctx.createReport("download", "Downloads");
    const ownedPaths: string[] = [];
    for (let index = 0; index < 2; index += 1) {
      const path = join(root, `part-${index}`);
      const file = await open(path, "wx", 0o600);
      await file.writeFile("partial");
      const ownedPart = partialFileIdentity(path, await file.stat({ bigint: true }));
      await file.close();
      ownedPaths.push(path);
      const transfer = ctx.createTransfer(
        report.id,
        "download",
        connectionId,
        "bucket",
        `partial-${index}`,
      );
      transfer.destination = join(root, `final-${index}`);
      ctx.downloadContexts.set(transfer.id, {
        destinationRoot: root,
        stripPrefix: "",
        ownedPart,
        request: {
          connectionId,
          bucket: "bucket",
          keys: [transfer.key],
          prefixes: [],
          destination: root,
          conflictPolicy: "overwrite",
        },
      });
      transfer.status = "failed";
      ctx.addReportDetail(report, {
        key: transfer.key,
        status: "failed",
        message: "Network interrupted",
      });
    }
    for (let index = 0; index < 200; index += 1) {
      const transfer = ctx.createTransfer(
        report.id,
        "download",
        connectionId,
        "bucket",
        String(index),
      );
      transfer.status = "succeeded";
      ctx.addReportDetail(report, { key: transfer.key, status: "succeeded", message: "Done" });
    }
    expect(ctx.downloadContexts.size).toBe(0);
    await rename(ownedPaths[1]!, `${ownedPaths[1]!}.old`);
    await writeFile(ownedPaths[1]!, "Unrelated replacement");
    expect(await runtime.cleanupIncompletePartFiles()).toBe(1);
    await expect(readFile(ownedPaths[0]!)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readFile(ownedPaths[1]!, "utf8")).toBe("Unrelated replacement");
  });

  it("retains visible failure contexts until retry and drops successful contexts after settlement", async () => {
    const { ctx } = await harness();
    const report = ctx.createReport("upload", "Uploads");
    const transfer = ctx.createTransfer(report.id, "upload", connectionId, "bucket", "retry");
    const request: UploadRequest = {
      connectionId,
      bucket: "bucket",
      prefix: "",
      paths: [],
      conflictPolicy: "overwrite",
    };
    ctx.uploadContexts.set(transfer.id, {
      request,
      item: { key: transfer.key, path: "/fixture", size: 10 },
    });
    ctx.setAbortController(transfer.id, new AbortController());
    transfer.status = "failed";
    ctx.deleteAbortController(transfer.id);
    expect(ctx.uploadContexts.has(transfer.id)).toBe(true);
    transfer.status = "succeeded";
    ctx.setAbortController(transfer.id, new AbortController());
    ctx.emit();
    expect(ctx.uploadContexts.has(transfer.id)).toBe(true);
    ctx.deleteAbortController(transfer.id);
    expect(ctx.uploadContexts.has(transfer.id)).toBe(false);
  });

  it("retries every failed upload from disk after its transfer rows leave history", async () => {
    let failing = true;
    const uploaded: string[] = [];
    const adapter = makeAdapter({
      putObject: async ({ body, key }) => {
        for await (const _chunk of body) {
          /* consume the owned pipeline */
        }
        if (failing) throw new Error("Provider unavailable");
        uploaded.push(key);
      },
    });
    const { root, ctx, runtime } = await harness(adapter);
    const path = join(root, "upload.txt");
    await writeFile(path, "content");
    const report = ctx.createReport("upload", "Batch");
    const request: UploadRequest = {
      connectionId,
      bucket: "bucket",
      prefix: "",
      paths: [path],
      conflictPolicy: "overwrite",
    };
    const retry = ctx.uploadRetryContext!(report.id, request);
    ctx.operationContexts.set(report.id, retry);
    const items = (async function* () {
      for (let index = 0; index < 400; index += 1) yield { path, key: `key-${index}`, size: 7 };
    })();
    await runUploadOperation(createUploadOperationHost(ctx), report, request, retry, items);
    expect(report).toMatchObject({
      status: "failed",
      failed: 400,
      retryable: true,
      detailsArchived: true,
    });
    expect(ctx.transfers).toHaveLength(200);
    expect(retry.attemptedItems).toHaveLength(0);
    failing = false;
    const replacement = await runtime.retryOperation(report.id);
    await waitForCondition(
      () => runtime.reports.find((entry) => entry.id === replacement.id)?.status === "succeeded",
    );
    expect(new Set(uploaded).size).toBe(400);
    expect(uploaded).toHaveLength(400);
    expect(runtime.reports[0]).toMatchObject({ id: replacement.id, succeeded: 400, failed: 0 });
    expect(report.retryable).toBeUndefined();
  });

  it("stops producers and keeps partial ownership when cleanup-history storage fails", async () => {
    const { root, ctx } = await harness(makeAdapter(), true);
    const report = ctx.createReport("download", "Downloads");
    const signal = ctx.operationSignal(report);
    const transfer = ctx.createTransfer(report.id, "download", connectionId, "bucket", "partial");
    const context = {
      destinationRoot: root,
      stripPrefix: "",
      ownedPart: { path: join(root, "owned.part"), dev: "1", ino: "2", birthtimeNs: "3" },
      request: {
        connectionId,
        bucket: "bucket",
        keys: ["partial"],
        prefixes: [],
        destination: root,
        conflictPolicy: "overwrite" as const,
      },
    };
    ctx.downloadContexts.set(transfer.id, context);
    transfer.status = "failed";
    for (let index = 0; index < 200; index += 1) {
      const completed = ctx.createTransfer(
        report.id,
        "upload",
        connectionId,
        "bucket",
        String(index),
      );
      completed.status = "succeeded";
    }
    expect(() => ctx.emit()).not.toThrow();
    expect(signal.aborted).toBe(true);
    expect(ctx.downloadContexts.get(transfer.id)).toBe(context);
    expect(ctx.transfers).toContain(transfer);
    expect(() => ctx.createReport("upload", "New work")).toThrow("Free disk space and restart");
  });

  it("surfaces archive write failures without reporting the result as archived", async () => {
    const { archive, ctx } = await harness();
    const report = ctx.createReport("download", "Archive failure");
    vi.spyOn(archive, "append").mockImplementation(() => {
      throw new Error("Disk full");
    });
    const detail: OperationDetail = { key: "key", status: "succeeded", message: "Done" };
    expect(() => ctx.addReportDetail(report, detail)).toThrow("Disk full");
    expect(report.itemCount).toBe(0);
    expect(report.detailsArchived).toBeUndefined();
  });
});
