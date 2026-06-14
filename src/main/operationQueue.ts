import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import pLimit, { type LimitFunction } from "p-limit";
import { createReadStream, createWriteStream } from "node:fs";
import type { Stats } from "node:fs";
import { lstat, mkdir, open, readdir, rename, rm, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { basename, dirname, extname, join, relative, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable, Transform } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { SINGLE_COPY_LIMIT_BYTES } from "../shared/constants.js";
import {
  connectionConcurrency,
  createId,
  formatBytes,
  integrityDecision,
  isSinglePartMd5Etag,
  localRelativePathForKey,
  normalizeUserMetadataKey,
  nowIso,
  validateObjectTags,
} from "../shared/model.js";
import type {
  ConnectionId,
  ConflictPolicy,
  DeleteObjectOutcome,
  DownloadRequest,
  MetadataRewriteInput,
  OperationDetail,
  OperationId,
  OperationReport,
  RenamePlan,
  RenamePlanItem,
  RenamePrefixPlanItem,
  RemoteConflictPolicy,
  TransferId,
  TransferItem,
  UploadRequest,
} from "../shared/types.js";
import { normalizeError } from "./errors.js";
import { warnBestEffort, type Logger } from "./logger.js";
import type { S3Adapter } from "./s3Adapter.js";

type ChangeListener = () => void;
interface ByteProgress {
  done: number;
  total?: number;
}

interface DownloadRetryContext {
  request: DownloadRequest;
  destinationRoot: string;
  stripPrefix: string;
  resumeIdentity?: DownloadResumeIdentity;
}

interface UploadRetryContext {
  request: UploadRequest;
  item: UploadPlanItem;
}

interface DownloadResumeIdentity {
  etag?: string;
  contentLength?: number;
}

type DownloadTargetResolution =
  | { status: "download"; path: string }
  | { status: "skip"; message: string }
  | { status: "cancel"; message: string };

interface UploadPlanItem {
  path: string;
  key: string;
  size: number;
}

interface PartialRegistry {
  register(path: string): Promise<void>;
  unregister(path: string): Promise<void>;
}

interface TagEditInput {
  connectionId: ConnectionId;
  bucket: string;
  key: string;
  tags: Record<string, string>;
}

interface DeleteInput {
  connectionId: ConnectionId;
  bucket: string;
  keys: string[];
  prefixes: string[];
}

type OperationRetryContext =
  | { kind: "upload"; input: UploadRequest; attemptedItems: UploadPlanItem[] }
  | { kind: "delete"; input: DeleteInput }
  | {
      kind: "rename";
      connectionId: ConnectionId;
      plan: RenamePlan;
      attemptedItems: RenamePlanItem[];
    }
  | { kind: "tag-edit"; input: TagEditInput }
  | { kind: "metadata-rewrite"; input: MetadataRewriteInput };

export class OperationQueue {
  readonly transfers: TransferItem[] = [];
  readonly reports: OperationReport[] = [];
  private readonly limits = new Map<ConnectionId, LimitFunction>();
  private readonly operationControllers = new Map<OperationId, AbortController>();
  private readonly abortControllers = new Map<TransferId, AbortController>();
  private readonly downloadContexts = new Map<TransferId, DownloadRetryContext>();
  private readonly uploadContexts = new Map<TransferId, UploadRetryContext>();
  private readonly operationContexts = new Map<OperationId, OperationRetryContext>();
  private readonly listeners = new Set<ChangeListener>();

  constructor(
    private readonly adapter: S3Adapter,
    private readonly logger: Logger,
    private readonly partialRegistry?: PartialRegistry,
  ) {}

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async startDownload(request: unknown): Promise<OperationReport> {
    const normalized = normalizeDownloadInput(request);
    const report = this.createReport("download", "Download queued.");
    void this.runDownload(report, normalized);
    return structuredClone(report);
  }

  async startUpload(request: unknown): Promise<OperationReport> {
    const normalized = normalizeUploadInput(request);
    const report = this.createReport("upload", "Upload queued.");
    const context: OperationRetryContext = {
      kind: "upload",
      input: normalized,
      attemptedItems: [],
    };
    this.operationContexts.set(report.id, context);
    void this.runUpload(report, normalized, context);
    return structuredClone(report);
  }

  async startDelete(input: unknown): Promise<OperationReport> {
    const normalized = normalizeDeleteInput(input);
    const report = this.createReport("delete", "Delete queued.");
    this.operationContexts.set(report.id, { kind: "delete", input: normalized });
    void this.runDelete(report, normalized);
    return structuredClone(report);
  }

  async startRename(connectionId: unknown, plan: unknown): Promise<OperationReport> {
    const normalizedConnectionId = normalizeRequiredString(
      connectionId,
      "Connection id",
    ) as ConnectionId;
    const normalizedPlan = normalizeRenamePlan(plan);
    const report = this.createReport(
      normalizedPlan.operation === "copy" ? "copy" : "rename",
      normalizedPlan.operation === "copy" ? "Copy queued." : "Move queued.",
    );
    const context: OperationRetryContext = {
      kind: "rename",
      connectionId: normalizedConnectionId,
      plan: normalizedPlan,
      attemptedItems: [...normalizedPlan.items],
    };
    this.operationContexts.set(report.id, context);
    void this.runRename(report, normalizedConnectionId, normalizedPlan, context);
    return structuredClone(report);
  }

  async startTagEdit(input: unknown): Promise<OperationReport> {
    const normalized = normalizeTagEditInput(input);
    const warnings = validateObjectTags(normalized.tags);
    if (warnings.length > 0) {
      throw new Error(warnings.join(" "));
    }
    const report = this.createReport("tag-edit", "Tag edit queued.");
    this.operationContexts.set(report.id, { kind: "tag-edit", input: normalized });
    void this.runSimple(
      report,
      normalized.connectionId,
      normalized.bucket,
      normalized.key,
      async (signal) => {
        await this.adapter.putTags(
          normalized.connectionId,
          normalized.bucket,
          normalized.key,
          normalized.tags,
          {
            abortSignal: signal,
          },
        );
        return "Tags updated.";
      },
    );
    return structuredClone(report);
  }

  async startMetadataRewrite(input: unknown): Promise<OperationReport> {
    const normalized = normalizeMetadataRewriteInput(input);
    const report = this.createReport("metadata-rewrite", "Metadata rewrite queued.");
    this.operationContexts.set(report.id, { kind: "metadata-rewrite", input: normalized });
    void this.runSimple(
      report,
      normalized.connectionId,
      normalized.bucket,
      normalized.key,
      async (signal) => {
        await this.adapter.rewriteMetadata({ ...normalized, abortSignal: signal });
        return "Metadata rewritten server-side.";
      },
    );
    return structuredClone(report);
  }

  cancelTransfer(id: TransferId): void {
    const controller = this.abortControllers.get(id);
    controller?.abort();
    const item = this.transfers.find((transfer) => transfer.id === id);
    if (item?.status === "queued") {
      this.markTransferCanceled(item, queuedCancelMessage(item.kind));
      this.emit();
    } else if (item?.status === "running") {
      item.status = "canceling";
      item.message = "Cancel requested.";
      this.emit();
    }
  }

  cancelOperation(id: OperationId): void {
    this.operationControllers.get(id)?.abort();
    const report = this.reports.find((item) => item.id === id);
    if (report && !isTerminalOperationStatus(report.status)) {
      report.status = "canceling";
      report.summary = "Cancel requested.";
      report.updatedAt = nowIso();
    }
    for (const transfer of this.transfers.filter((item) => item.operationId === id)) {
      this.cancelTransfer(transfer.id);
    }
    this.emit();
  }

  async shutdown(): Promise<void> {
    for (const id of this.operationControllers.keys()) {
      this.cancelOperation(id);
    }
    for (const controller of this.abortControllers.values()) {
      controller.abort();
    }
    await this.cleanupIncompletePartFiles();
  }

  async cleanupIncompletePartFiles(): Promise<number> {
    const paths = new Set(
      this.transfers
        .filter((transfer) => transfer.kind === "download")
        .filter((transfer) => transfer.status !== "succeeded" && transfer.status !== "skipped")
        .map((transfer) => transfer.destination)
        .filter((destination): destination is string => Boolean(destination))
        .map(partPathForDestination),
    );
    let removed = 0;
    for (const path of paths) {
      try {
        const exists = await lstat(path).then(
          () => true,
          (error) => !isMissingFileError(error),
        );
        if (!exists) {
          await this.partialRegistry?.unregister(path).catch(() => undefined);
          continue;
        }
        await rm(path, { force: true });
        await this.partialRegistry?.unregister(path).catch(() => undefined);
        removed += 1;
      } catch (error) {
        await this.logger
          .warn("Failed to clean incomplete download part file", { path, error })
          .catch(() => undefined);
      }
    }
    return removed;
  }

  async retryTransfer(id: TransferId): Promise<OperationReport> {
    const transfer = this.transfers.find((item) => item.id === id);
    const downloadContext = this.downloadContexts.get(id);
    const uploadContext = this.uploadContexts.get(id);
    if (
      !transfer ||
      ((transfer.kind !== "download" || !downloadContext) &&
        (transfer.kind !== "upload" || !uploadContext))
    ) {
      throw new Error("Transfer cannot be retried.");
    }
    if (transfer.status !== "failed" && transfer.status !== "canceled") {
      throw new Error("Only failed or canceled transfers can be retried.");
    }
    const report = this.createReport(transfer.kind, "Retry queued.");
    transfer.operationId = report.id;
    transfer.status = "queued";
    transfer.message = "Retry queued.";
    transfer.error = undefined;
    transfer.startedAt = undefined;
    transfer.completedAt = undefined;
    transfer.bytesDone = 0;
    transfer.bytesTotal = undefined;
    this.emit();
    if (transfer.kind === "upload") {
      void this.runUploadTransferRetry(report, transfer, uploadContext!);
    } else {
      void this.runDownloadTransferRetry(report, transfer, downloadContext!);
    }
    return structuredClone(report);
  }

  async retryOperation(id: OperationId): Promise<OperationReport> {
    const report = this.reports.find((item) => item.id === id);
    const context = this.operationContexts.get(id);
    if (!report || !context) {
      throw new Error("Operation report cannot be retried.");
    }
    if (report.status !== "failed") {
      throw new Error("Only failed operation reports can be retried.");
    }
    if (report.retryable !== true) {
      throw new Error("Operation report is no longer retryable.");
    }
    const failedDetails = report.details.filter((detail) => detail.status === "failed");
    if (failedDetails.length === 0) {
      throw new Error("Operation report has no failed items to retry.");
    }
    if (context.kind === "upload") {
      const items = failedDetails.flatMap((detail) => {
        const attempted = context.attemptedItems.find((item) => item.key === detail.key);
        return attempted ? [attempted] : [];
      });
      if (items.length === 0) {
        throw new Error("Upload report has no failed file uploads to retry.");
      }
      const retryReport = this.createReport("upload", "Upload retry queued.");
      const retryContext: OperationRetryContext = {
        kind: "upload",
        input: context.input,
        attemptedItems: [...items],
      };
      this.operationContexts.set(retryReport.id, retryContext);
      void this.runUpload(retryReport, context.input, retryContext, items);
      return structuredClone(retryReport);
    }
    if (context.kind === "delete") {
      return this.startDelete({
        ...context.input,
        keys: failedDetails.map((detail) => detail.key),
        prefixes: [],
      });
    }
    if (context.kind === "rename") {
      const items = failedDetails.flatMap((detail) => {
        if (!detail.targetKey) {
          return [];
        }
        const attempted = context.attemptedItems.find(
          (item) => item.sourceKey === detail.key && item.destinationKey === detail.targetKey,
        );
        const retryItem: RenamePlanItem = {
          sourceKey: detail.key,
          destinationKey: detail.targetKey,
          deleteOriginalAfterCopy:
            attempted?.deleteOriginalAfterCopy ?? context.plan.operation === "move",
        };
        if (attempted?.size !== undefined) {
          retryItem.size = attempted.size;
        }
        return [retryItem];
      });
      if (items.length === 0) {
        throw new Error("Rename report has no failed object moves to retry.");
      }
      return this.startRename(context.connectionId, {
        ...context.plan,
        items,
        prefixItems: [],
        requiresMultipartCopy: items.some((item) => (item.size ?? 0) > SINGLE_COPY_LIMIT_BYTES),
      });
    }
    if (context.kind === "tag-edit") {
      return this.startTagEdit(context.input);
    }
    return this.startMetadataRewrite(context.input);
  }

  private async runDownload(report: OperationReport, request: DownloadRequest): Promise<void> {
    const signal = this.operationSignal(report);
    const tasks: Promise<void>[] = [];
    try {
      this.markReportRunning(report);
      const destination = request.destination;
      if (!destination) {
        throw new Error("No download destination selected.");
      }
      if (
        request.destinationKind === "file" &&
        (request.keys.length !== 1 || request.prefixes.length > 0)
      ) {
        throw new Error("Exact file destinations are only valid for a single object download.");
      }
      let queued = 0;
      let discoveredFromPrefixes = 0;
      const hasPrefixDownloads = request.prefixes.length > 0;
      const updateProgress = () => {
        const bytes = this.transferByteProgress(report.id, "download");
        const progressSummary = hasPrefixDownloads
          ? `Download running: ${queued.toLocaleString()} queued, ${discoveredFromPrefixes.toLocaleString()} discovered from prefixes, ${report.succeeded.toLocaleString()} complete, ${formatByteProgress(bytes)} downloaded. Prefix totals are still being discovered.`
          : `Download running: ${queued.toLocaleString()} queued, ${report.succeeded.toLocaleString()} complete, ${formatByteProgress(bytes)} downloaded.`;
        this.updateReportSummary(report, progressSummary);
      };
      updateProgress();
      for (const key of request.keys) {
        if (signal.aborted) {
          break;
        }
        queued += 1;
        tasks.push(
          this.enqueueDownload(report, request, key, destination, "", signal, updateProgress),
        );
        updateProgress();
      }
      for (const prefix of request.prefixes) {
        if (signal.aborted) {
          break;
        }
        this.updateReportSummary(
          report,
          `Download running: listing ${prefix} (${discoveredFromPrefixes.toLocaleString()} discovered from prefixes). Prefix totals are still being discovered.`,
        );
        for await (const object of this.adapter.listObjectsRecursive(
          request.connectionId,
          request.bucket,
          prefix,
          { abortSignal: signal },
        )) {
          if (signal.aborted) {
            break;
          }
          if (!object.key.startsWith(prefix)) {
            this.addReportDetail(report, {
              key: object.key,
              status: "skipped",
              message: "Skipped object outside requested prefix.",
            });
            updateProgress();
            continue;
          }
          queued += 1;
          discoveredFromPrefixes += 1;
          tasks.push(
            this.enqueueDownload(
              report,
              request,
              object.key,
              destination,
              "",
              signal,
              updateProgress,
            ),
          );
          updateProgress();
        }
      }
      await Promise.all(tasks);
      this.finishReport(report, { canceled: signal.aborted });
    } catch (error) {
      await Promise.allSettled(tasks);
      if (signal.aborted) {
        this.finishReport(report, { canceled: true });
      } else {
        this.failReport(report, error);
      }
    }
  }

  private async enqueueDownload(
    report: OperationReport,
    request: DownloadRequest,
    key: string,
    destinationRoot: string,
    stripPrefix: string,
    operationSignal: AbortSignal,
    onProgress?: () => void,
  ): Promise<void> {
    const transfer = this.createTransfer(
      report.id,
      "download",
      request.connectionId,
      request.bucket,
      key,
    );
    this.downloadContexts.set(transfer.id, { request, destinationRoot, stripPrefix });
    const limit = this.limitFor(request.connectionId);
    await limit(async () => {
      if (operationSignal.aborted || transfer.status === "canceled") {
        this.markTransferCanceled(transfer, "Canceled before download started.");
      } else {
        await this.downloadOne(
          transfer,
          request,
          destinationRoot,
          stripPrefix,
          undefined,
          onProgress,
        );
      }
      this.addReportDetail(report, {
        key,
        status: operationDetailStatusForTransfer(transfer),
        message: transfer.message,
        error: transfer.error,
      });
      onProgress?.();
    });
  }

  private async runDownloadTransferRetry(
    report: OperationReport,
    transfer: TransferItem,
    context: DownloadRetryContext,
  ): Promise<void> {
    const signal = this.operationSignal(report);
    this.markReportRunning(report);
    await this.limitFor(transfer.connectionId)(async () => {
      if (signal.aborted || transfer.status === "canceled") {
        this.markTransferCanceled(transfer, "Canceled before download started.");
      } else {
        await this.downloadOne(
          transfer,
          context.request,
          context.destinationRoot,
          context.stripPrefix,
          transfer.destination,
        );
      }
      this.addReportDetail(report, {
        key: transfer.key,
        status: operationDetailStatusForTransfer(transfer),
        message: transfer.message,
        error: transfer.error,
      });
      this.finishReport(report, { canceled: signal.aborted });
    });
  }

  private async runUploadTransferRetry(
    report: OperationReport,
    transfer: TransferItem,
    context: UploadRetryContext,
  ): Promise<void> {
    const signal = this.operationSignal(report);
    this.markReportRunning(report);
    await this.limitFor(transfer.connectionId)(async () => {
      if (signal.aborted || transfer.status === "canceled") {
        this.markTransferCanceled(transfer, "Canceled before upload started.");
      } else {
        await this.uploadOne(transfer, context.request, context.item, signal);
      }
      this.addReportDetail(report, {
        key: transfer.key,
        status: operationDetailStatusForTransfer(transfer),
        message: transfer.message,
        error: transfer.error,
      });
      this.finishReport(report, { canceled: signal.aborted });
    });
  }

  private async downloadOne(
    transfer: TransferItem,
    request: DownloadRequest,
    destinationRoot: string,
    stripPrefix: string,
    preferredDestination?: string,
    onProgress?: () => void,
  ): Promise<void> {
    const controller = new AbortController();
    this.abortControllers.set(transfer.id, controller);
    try {
      transfer.status = "running";
      transfer.startedAt = nowIso();
      transfer.attempts += 1;
      transfer.message = "Downloading.";
      this.emit();
      const { client } = await this.adapter.bundle(request.connectionId, request.bucket);
      const head = await client.send(
        new HeadObjectCommand({
          Bucket: request.bucket,
          Key: transfer.key,
          ChecksumMode: "ENABLED",
        }),
        {
          abortSignal: controller.signal,
        },
      );
      const contentLength = providerNonNegativeNumber(head.ContentLength);
      const headEtag = normalizeOptionalProviderString(head.ETag);
      const resumeIdentity: DownloadResumeIdentity = {
        ...(headEtag ? { etag: headEtag } : {}),
        ...(contentLength === undefined ? {} : { contentLength }),
      };
      transfer.bytesTotal = contentLength;
      onProgress?.();
      throwIfAborted(controller.signal);
      const target = await resolveDownloadTarget(
        destinationRoot,
        transfer.key,
        stripPrefix,
        request.conflictPolicy,
        request.destinationKind ?? "directory",
        preferredDestination,
      );
      throwIfAborted(controller.signal);
      if (target.status === "skip") {
        transfer.status = "skipped";
        transfer.message = target.message;
        transfer.completedAt = nowIso();
        this.emit();
        return;
      }
      if (target.status === "cancel") {
        transfer.status = "canceled";
        transfer.message = target.message;
        transfer.completedAt = nowIso();
        this.emit();
        return;
      }
      const finalPath = target.path;
      transfer.destination = finalPath;
      await mkdir(dirname(finalPath), { recursive: true });
      const partPath = `${finalPath}.part`;
      const partEntry = await lstatIfExists(partPath);
      if (partEntry && !partEntry.isFile()) {
        throw new Error("Download part file already exists and is not a regular file.");
      }
      await this.partialRegistry?.register(partPath).catch(() => undefined);
      let current = partEntry?.size ?? 0;
      const retryContext = this.downloadContexts.get(transfer.id)!;
      const partCoversKnownObject = contentLength !== undefined && current >= contentLength;
      if (
        current > 0 &&
        (partCoversKnownObject ||
          !retryContext.resumeIdentity ||
          downloadResumeIdentityChanged(retryContext.resumeIdentity, resumeIdentity))
      ) {
        await rm(partPath, { force: true });
        current = 0;
      }
      retryContext.resumeIdentity = resumeIdentity;
      transfer.bytesDone = current;
      onProgress?.();
      throwIfAborted(controller.signal);
      const response = await client.send(
        new GetObjectCommand({
          Bucket: request.bucket,
          Key: transfer.key,
          Range: current > 0 ? `bytes=${current}-` : undefined,
          IfMatch: current > 0 ? headEtag : undefined,
        }),
        { abortSignal: controller.signal },
      );
      throwIfAborted(controller.signal);
      await pipeline(
        await bodyToReadable(response.Body),
        progressTransform((bytes) => {
          transfer.bytesDone += bytes;
          onProgress?.();
          this.emit();
        }),
        createWriteStream(partPath, { flags: current > 0 ? "a" : "w" }),
        { signal: controller.signal },
      );
      throwIfAborted(controller.signal);
      await fsyncFile(partPath);
      await verifyDownload(
        partPath,
        headEtag,
        contentLength,
        definedDownloadChecksum({
          crc32: head.ChecksumCRC32,
          crc32c: head.ChecksumCRC32C,
          sha1: head.ChecksumSHA1,
          sha256: head.ChecksumSHA256,
        }),
      );
      throwIfAborted(controller.signal);
      await rename(partPath, finalPath);
      await fsyncDirectory(dirname(finalPath));
      await this.partialRegistry?.unregister(partPath).catch(() => undefined);
      transfer.status = "succeeded";
      transfer.message = "Download complete.";
      transfer.completedAt = nowIso();
      this.emit();
    } catch (error) {
      if (controller.signal.aborted) {
        transfer.status = "canceled";
        transfer.message = "Canceled.";
        await this.cleanupTransferPartFile(transfer);
      } else {
        transfer.status = "failed";
        transfer.error = normalizeError(error, "download object");
        transfer.message = transfer.error.message;
        await this.unregisterMissingTransferPartFile(transfer);
      }
      transfer.completedAt = nowIso();
      this.emit();
    } finally {
      this.abortControllers.delete(transfer.id);
    }
  }

  private async runUpload(
    report: OperationReport,
    request: UploadRequest,
    retryContext: Extract<OperationRetryContext, { kind: "upload" }>,
    retryItems?: UploadPlanItem[],
  ): Promise<void> {
    const signal = this.operationSignal(report);
    const tasks: Promise<void>[] = [];
    try {
      this.markReportRunning(report);
      let queued = 0;
      const updateProgress = () => {
        const bytes = this.transferByteProgress(report.id, "upload");
        this.updateReportSummary(
          report,
          `Upload running: ${queued.toLocaleString()} queued, ${report.succeeded.toLocaleString()} complete, ${formatByteProgress(bytes)} uploaded.`,
        );
      };
      updateProgress();
      const items = retryItems ?? (await discoverUploadItems(request, signal));
      if (items.length === 0) {
        this.updateReportSummary(report, "Upload finished: no files found.");
      }
      for (const item of items) {
        if (signal.aborted) {
          break;
        }
        rememberUploadRetryItem(retryContext, item);
        queued += 1;
        tasks.push(this.enqueueUpload(report, request, item, signal, updateProgress));
        updateProgress();
      }
      await Promise.all(tasks);
      this.finishReport(report, { canceled: signal.aborted });
    } catch (error) {
      await Promise.allSettled(tasks);
      if (signal.aborted) {
        this.finishReport(report, { canceled: true });
      } else {
        this.failReport(report, error);
      }
    }
  }

  private async enqueueUpload(
    report: OperationReport,
    request: UploadRequest,
    item: UploadPlanItem,
    operationSignal: AbortSignal,
    onProgress?: () => void,
  ): Promise<void> {
    const transfer = this.createTransfer(
      report.id,
      "upload",
      request.connectionId,
      request.bucket,
      item.key,
    );
    transfer.bytesTotal = item.size;
    this.uploadContexts.set(transfer.id, { request, item });
    const limit = this.limitFor(request.connectionId);
    await limit(async () => {
      if (operationSignal.aborted || transfer.status === "canceled") {
        this.markTransferCanceled(transfer, "Canceled before upload started.");
      } else {
        await this.uploadOne(transfer, request, item, operationSignal, onProgress);
      }
      this.addReportDetail(report, {
        key: item.key,
        status: operationDetailStatusForTransfer(transfer),
        message: transfer.message,
        error: transfer.error,
      });
      onProgress?.();
    });
  }

  private async uploadOne(
    transfer: TransferItem,
    request: UploadRequest,
    item: UploadPlanItem,
    operationSignal: AbortSignal,
    onProgress?: () => void,
  ): Promise<void> {
    const controller = new AbortController();
    this.abortControllers.set(transfer.id, controller);
    try {
      throwIfAborted(operationSignal);
      transfer.status = "running";
      transfer.startedAt = nowIso();
      transfer.attempts += 1;
      transfer.bytesDone = 0;
      transfer.bytesTotal = item.size;
      transfer.message = "Uploading.";
      this.emit();
      const conflict = await resolveUploadTarget(
        this.adapter,
        request,
        item.key,
        controller.signal,
      );
      if (conflict.status === "skip") {
        transfer.status = "skipped";
        transfer.message = conflict.message;
        transfer.completedAt = nowIso();
        this.emit();
        return;
      }
      if (conflict.status === "cancel") {
        transfer.status = "canceled";
        transfer.message = conflict.message;
        transfer.completedAt = nowIso();
        this.emit();
        return;
      }
      throwIfAborted(operationSignal);
      await this.adapter.putObject({
        connectionId: request.connectionId,
        bucket: request.bucket,
        key: item.key,
        body: createReadStream(item.path).pipe(
          progressTransform((bytes) => {
            transfer.bytesDone += bytes;
            onProgress?.();
            this.emit();
          }),
        ),
        size: item.size,
        abortSignal: controller.signal,
      });
      throwIfAborted(operationSignal);
      transfer.status = "succeeded";
      transfer.bytesDone = item.size;
      transfer.message = "Upload complete.";
      transfer.completedAt = nowIso();
      this.emit();
    } catch (error) {
      if (controller.signal.aborted || operationSignal.aborted) {
        transfer.status = "canceled";
        transfer.message = "Canceled.";
      } else {
        transfer.status = "failed";
        transfer.error = normalizeError(error, "upload object");
        transfer.message = transfer.error.message;
      }
      transfer.completedAt = nowIso();
      this.emit();
    } finally {
      this.abortControllers.delete(transfer.id);
    }
  }

  private async runDelete(report: OperationReport, input: DeleteInput): Promise<void> {
    const signal = this.operationSignal(report);
    try {
      this.markReportRunning(report);
      const pendingKeys = [...input.keys];
      let discovered = pendingKeys.length;
      const updateProgress = (phase: "listing" | "deleting" = "listing") => {
        this.updateReportSummary(
          report,
          phase === "listing"
            ? `Delete running: ${discovered.toLocaleString()} object(s) discovered, ${report.succeeded.toLocaleString()} deleted.`
            : `Delete running: deleting ${report.succeeded.toLocaleString()} of ${discovered.toLocaleString()} discovered object(s).`,
        );
      };
      const flushPending = async (): Promise<void> => {
        if (pendingKeys.length === 0 || signal.aborted) {
          return;
        }
        const batch = pendingKeys.splice(0, 1000);
        updateProgress("deleting");
        let outcomes: OperationDetail[];
        try {
          outcomes =
            (await this.limitFor(input.connectionId)(async () =>
              this.adapter.deleteObjects(input.connectionId, input.bucket, batch, {
                abortSignal: signal,
              }),
            )) ?? successfulDeleteOutcomes(batch);
        } catch (error) {
          const normalized = normalizeError(error, "delete");
          outcomes = batch.map((key) =>
            signal.aborted
              ? {
                  key,
                  status: "canceled" as const,
                  message: "Canceled before delete batch finished.",
                }
              : {
                  key,
                  status: "failed" as const,
                  message: normalized.message,
                  error: normalized,
                },
          );
        }
        for (const outcome of outcomes) {
          this.addReportDetail(report, {
            key: outcome.key,
            status: outcome.status,
            message: outcome.message,
            error: outcome.error,
          });
        }
        updateProgress("deleting");
      };
      updateProgress();
      for (const prefix of input.prefixes) {
        if (signal.aborted) {
          break;
        }
        this.updateReportSummary(
          report,
          `Delete running: listing ${prefix} (${discovered.toLocaleString()} object(s) discovered).`,
        );
        for await (const object of this.adapter.listObjectsRecursive(
          input.connectionId,
          input.bucket,
          prefix,
          { abortSignal: signal },
        )) {
          if (signal.aborted) {
            break;
          }
          pendingKeys.push(object.key);
          discovered += 1;
          if (pendingKeys.length >= 1000) {
            await flushPending();
          }
          updateProgress();
        }
      }
      await flushPending();
      this.finishReport(report, { canceled: signal.aborted });
    } catch (error) {
      if (signal.aborted) {
        this.finishReport(report, { canceled: true });
      } else {
        this.failReport(report, error);
      }
    }
  }
  private async deleteOriginalAfterRename(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    signal: AbortSignal,
  ): Promise<DeleteObjectOutcome> {
    const outcomes =
      (await this.adapter.deleteObjects(connectionId, bucket, [key], {
        abortSignal: signal,
      })) ?? successfulDeleteOutcomes([key]);
    return (
      outcomes[0] ?? {
        key,
        status: "succeeded",
        message: "Deleted current version.",
      }
    );
  }

  private async runRename(
    report: OperationReport,
    connectionId: ConnectionId,
    plan: RenamePlan,
    retryContext?: Extract<OperationRetryContext, { kind: "rename" }>,
  ): Promise<void> {
    const signal = this.operationSignal(report);
    try {
      this.markReportRunning(report);
      let discoveredFromPrefixes = 0;
      const operationNoun = plan.operation === "copy" ? "Copy" : "Move";
      const operationVerb = plan.operation === "copy" ? "copy" : "move";
      const skippedCount = () => report.details.filter((item) => item.status === "skipped").length;
      const updateProgress = () => {
        this.updateReportSummary(
          report,
          `${operationNoun} running: ${report.succeeded.toLocaleString()} copied, ${report.failed.toLocaleString()} failed, ${report.canceled.toLocaleString()} canceled, ${skippedCount().toLocaleString()} skipped, ${discoveredFromPrefixes.toLocaleString()} discovered from prefixes.`,
        );
      };
      const moveItem = async (item: RenamePlanItem): Promise<"continue" | "stop"> => {
        if (signal.aborted) {
          return "stop";
        }
        let destinationAlreadyExists = false;
        try {
          destinationAlreadyExists = await this.destinationExists(
            connectionId,
            plan.destinationBucket,
            item.destinationKey,
            signal,
          );
        } catch (error) {
          if (signal.aborted) {
            this.addReportDetail(report, {
              key: item.sourceKey,
              targetKey: item.destinationKey,
              status: "canceled",
              message: "Canceled before destination conflict check finished.",
            });
            updateProgress();
            return "stop";
          }
          const normalized = normalizeError(error, "head destination object");
          this.addReportDetail(report, {
            key: item.sourceKey,
            targetKey: item.destinationKey,
            status: "failed",
            message: `Could not check destination before ${operationVerb}: ${normalized.message}`,
            error: normalized,
          });
          updateProgress();
          return "continue";
        }
        if (destinationAlreadyExists) {
          if (plan.remoteConflictPolicy === "skip") {
            this.addReportDetail(report, {
              key: item.sourceKey,
              targetKey: item.destinationKey,
              status: "skipped",
              message: "Destination already exists; original was left untouched.",
            });
            updateProgress();
            return "continue";
          }
          if (plan.remoteConflictPolicy === "cancel") {
            this.addReportDetail(report, {
              key: item.sourceKey,
              targetKey: item.destinationKey,
              status: "canceled",
              message: `Destination already exists; ${operationVerb} canceled before copy.`,
            });
            updateProgress();
            return "stop";
          }
        }
        if (signal.aborted) {
          return "stop";
        }
        let canceledAfterCopy = false;
        let copiedDestination = false;
        let deleteOutcome: DeleteObjectOutcome | undefined;
        try {
          await this.limitFor(connectionId)(async () => {
            await this.adapter.copyObject({
              connectionId,
              sourceBucket: plan.sourceBucket,
              sourceKey: item.sourceKey,
              destinationBucket: plan.destinationBucket,
              destinationKey: item.destinationKey,
              ...(item.size === undefined ? {} : { size: item.size }),
              abortSignal: signal,
            });
            copiedDestination = true;
            if (item.deleteOriginalAfterCopy) {
              if (signal.aborted) {
                canceledAfterCopy = true;
                return;
              }
              deleteOutcome = await this.deleteOriginalAfterRename(
                connectionId,
                plan.sourceBucket,
                item.sourceKey,
                signal,
              );
            }
          });
        } catch (error) {
          if (signal.aborted) {
            this.addReportDetail(report, {
              key: item.sourceKey,
              targetKey: item.destinationKey,
              status: "canceled",
              message: "Cancel requested before move finished; original was left untouched.",
            });
            updateProgress();
            return "stop";
          }
          const normalized = normalizeError(
            error,
            copiedDestination ? "delete original after rename" : operationVerb,
          );
          this.addReportDetail(report, {
            key: item.sourceKey,
            targetKey: item.destinationKey,
            status: "failed",
            message: copiedDestination
              ? `Copied destination, but original delete failed: ${normalized.message}`
              : normalized.message,
            error: normalized,
          });
          updateProgress();
          return "continue";
        }
        if (canceledAfterCopy) {
          this.addReportDetail(report, {
            key: item.sourceKey,
            targetKey: item.destinationKey,
            status: "canceled",
            message: "Cancel requested after destination copy; original was left untouched.",
          });
          updateProgress();
          return "stop";
        }
        if (deleteOutcome?.status === "failed") {
          this.addReportDetail(report, {
            key: item.sourceKey,
            targetKey: item.destinationKey,
            status: "failed",
            message: `Copied destination, but original delete failed: ${deleteOutcome.message}`,
            error: deleteOutcome.error,
          });
          updateProgress();
          return "continue";
        }
        this.addReportDetail(report, {
          key: item.sourceKey,
          targetKey: item.destinationKey,
          status: "succeeded",
          message: item.deleteOriginalAfterCopy
            ? "Copied destination, then deleted original."
            : "Copied destination; original left untouched.",
        });
        updateProgress();
        return "continue";
      };

      updateProgress();
      let stopped = false;
      for (const item of plan.items) {
        if ((await moveItem(item)) === "stop") {
          stopped = true;
          break;
        }
      }
      if (!stopped) {
        for (const prefixItem of plan.prefixItems ?? []) {
          if (signal.aborted) {
            stopped = true;
            break;
          }
          for await (const object of this.adapter.listObjectsRecursive(
            connectionId,
            plan.sourceBucket,
            prefixItem.sourcePrefix,
            { abortSignal: signal },
          )) {
            if (signal.aborted) {
              stopped = true;
              break;
            }
            discoveredFromPrefixes += 1;
            updateProgress();
            if (!object.key.startsWith(prefixItem.sourcePrefix)) {
              this.addReportDetail(report, {
                key: object.key,
                status: "skipped",
                message:
                  "Skipped object outside the requested source prefix; original was left untouched.",
              });
              updateProgress();
              continue;
            }
            const suffix = object.key.slice(prefixItem.sourcePrefix.length);
            if (
              (await moveItem(
                rememberRenameRetryItem(retryContext, {
                  sourceKey: object.key,
                  destinationKey: `${prefixItem.destinationPrefix}${suffix}`,
                  size: object.size,
                  deleteOriginalAfterCopy: plan.operation === "move",
                }),
              )) === "stop"
            ) {
              stopped = true;
              break;
            }
          }
          if (stopped) {
            break;
          }
        }
      }
      this.finishReport(report, { canceled: signal.aborted || stopped });
    } catch (error) {
      if (signal.aborted) {
        this.finishReport(report, { canceled: true });
      } else {
        this.failReport(report, error);
      }
    }
  }

  private async destinationExists(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    signal: AbortSignal,
  ): Promise<boolean> {
    try {
      await this.adapter.headObject(connectionId, bucket, key, false, { abortSignal: signal });
      return true;
    } catch (error) {
      const normalized = normalizeError(error, "head destination object");
      if (normalized.category === "not-found") {
        return false;
      }
      throw error;
    }
  }

  private async runSimple(
    report: OperationReport,
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    fn: (signal: AbortSignal) => Promise<string>,
  ): Promise<void> {
    const signal = this.operationSignal(report);
    try {
      this.markReportRunning(report);
      if (signal.aborted) {
        this.addReportDetail(report, {
          key,
          status: "canceled",
          message: "Canceled before operation started.",
        });
        this.finishReport(report, { canceled: true });
        return;
      }
      const message = await this.limitFor(connectionId)(async () => {
        if (signal.aborted) {
          return undefined;
        }
        return fn(signal);
      });
      if (message === undefined) {
        this.addReportDetail(report, {
          key,
          status: "canceled",
          message: "Canceled before operation started.",
        });
        this.finishReport(report, { canceled: true });
        return;
      }
      this.addReportDetail(report, { key, status: "succeeded", message });
      this.finishReport(report);
    } catch (error) {
      if (signal.aborted) {
        this.addReportDetail(report, {
          key,
          status: "canceled",
          message: "Canceled before operation finished.",
        });
        this.finishReport(report, { canceled: true });
      } else {
        const normalized = normalizeError(error, report.kind);
        this.addReportDetail(report, {
          key,
          status: "failed",
          message: normalized.message,
          error: normalized,
        });
        this.failReport(report, normalized, { countFailure: false });
      }
    }
    void bucket;
  }

  private createReport(kind: OperationReport["kind"], summary: string): OperationReport {
    const report: OperationReport = {
      id: createId<"OperationId">("op"),
      kind,
      status: "queued",
      createdAt: nowIso(),
      updatedAt: nowIso(),
      summary,
      itemCount: 0,
      succeeded: 0,
      failed: 0,
      canceled: 0,
      details: [],
    };
    this.operationControllers.set(report.id, new AbortController());
    this.reports.unshift(report);
    this.emit();
    return report;
  }

  private operationSignal(report: OperationReport): AbortSignal {
    return this.operationControllers.get(report.id)!.signal;
  }

  private markReportRunning(report: OperationReport): void {
    if (report.status === "queued") {
      report.status = "running";
      report.updatedAt = nowIso();
      this.emit();
    }
  }

  private markTransferCanceled(transfer: TransferItem, message: string): void {
    if (
      transfer.status === "succeeded" ||
      transfer.status === "failed" ||
      transfer.status === "canceled" ||
      transfer.status === "skipped"
    ) {
      return;
    }
    transfer.status = "canceled";
    transfer.message = message;
    transfer.completedAt = nowIso();
  }

  private createTransfer(
    operationId: OperationId,
    kind: TransferItem["kind"],
    connectionId: ConnectionId,
    bucket: string,
    key: string,
  ): TransferItem {
    const transfer: TransferItem = {
      id: createId<"TransferId">("transfer"),
      operationId,
      kind,
      status: "queued",
      connectionId,
      bucket,
      key,
      bytesDone: 0,
      attempts: 0,
      message: "Queued.",
    };
    this.transfers.unshift(transfer);
    this.emit();
    return transfer;
  }

  private addReportDetail(report: OperationReport, detail: OperationDetail): void {
    report.details.push(detail);
    report.itemCount = report.details.length;
    report.succeeded = report.details.filter((item) => item.status === "succeeded").length;
    report.failed = report.details.filter((item) => item.status === "failed").length;
    report.canceled = report.details.filter((item) => item.status === "canceled").length;
    this.updateRetryableState(report);
    report.updatedAt = nowIso();
    this.emit();
  }

  private updateReportSummary(report: OperationReport, summary: string): void {
    if (isTerminalOperationStatus(report.status)) {
      return;
    }
    report.summary = summary;
    report.updatedAt = nowIso();
    this.emit();
  }

  private transferByteProgress(operationId: OperationId, kind: TransferItem["kind"]): ByteProgress {
    const transfers = this.transfers.filter(
      (transfer) => transfer.operationId === operationId && transfer.kind === kind,
    );
    const done = transfers.reduce((total, transfer) => total + transfer.bytesDone, 0);
    const knownTotals = transfers
      .map((transfer) => transfer.bytesTotal)
      .filter((value): value is number => value !== undefined);
    const total =
      transfers.length > 0 && knownTotals.length === transfers.length
        ? knownTotals.reduce((sum, value) => sum + value, 0)
        : undefined;
    return { done, total };
  }

  private finishReport(report: OperationReport, options: { canceled?: boolean } = {}): void {
    const skipped = report.details.filter((item) => item.status === "skipped").length;
    report.status =
      report.failed > 0
        ? "failed"
        : report.canceled > 0 || options.canceled
          ? "canceled"
          : report.succeeded === 0 && skipped > 0
            ? "skipped"
            : "succeeded";
    const verb = options.canceled ? "canceled" : "finished";
    report.summary = `${report.kind} ${verb}: ${report.succeeded} succeeded, ${report.failed} failed, ${report.canceled} canceled, ${skipped} skipped.`;
    this.updateRetryableState(report);
    report.updatedAt = nowIso();
    this.operationControllers.delete(report.id);
    this.emit();
  }

  private failReport(
    report: OperationReport,
    error: unknown,
    options: { countFailure?: boolean } = {},
  ): void {
    const normalized = normalizeError(error, report.kind);
    report.status = "failed";
    if (options.countFailure ?? true) {
      report.failed += 1;
    }
    report.summary = normalized.message;
    this.updateRetryableState(report);
    report.updatedAt = nowIso();
    warnBestEffort(this.logger, `Operation failed: ${report.kind}`, normalized);
    this.operationControllers.delete(report.id);
    this.emit();
  }

  private limitFor(connectionId: ConnectionId): LimitFunction {
    const existing = this.limits.get(connectionId);
    if (existing) {
      return existing;
    }
    const limit = pLimit(connectionConcurrency());
    this.limits.set(connectionId, limit);
    return limit;
  }

  private updateRetryableState(report: OperationReport): void {
    if (
      report.status === "failed" &&
      this.operationContexts.has(report.id) &&
      report.details.some((detail) => detail.status === "failed")
    ) {
      report.retryable = true;
      return;
    }
    delete report.retryable;
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (error) {
        warnBestEffort(this.logger, "Operation queue listener failed", error);
      }
    }
  }

  private async cleanupTransferPartFile(transfer: TransferItem): Promise<void> {
    if (transfer.destination) {
      const partPath = partPathForDestination(transfer.destination);
      await rm(partPath, { force: true });
      await this.partialRegistry?.unregister(partPath).catch(() => undefined);
    }
  }

  private async unregisterMissingTransferPartFile(transfer: TransferItem): Promise<void> {
    if (!transfer.destination) {
      return;
    }
    const partPath = partPathForDestination(transfer.destination);
    const exists = await lstat(partPath).then(
      () => true,
      (error) => !isMissingFileError(error),
    );
    if (!exists) {
      await this.partialRegistry?.unregister(partPath).catch(() => undefined);
    }
  }
}

function isTerminalOperationStatus(status: OperationReport["status"]): boolean {
  return (
    status === "succeeded" || status === "failed" || status === "canceled" || status === "skipped"
  );
}

function partPathForDestination(destination: string): string {
  return destination + ".part";
}

function isMissingFileError(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && (error as { code?: unknown }).code === "ENOENT",
  );
}

function downloadResumeIdentityChanged(
  previous: DownloadResumeIdentity,
  current: DownloadResumeIdentity,
): boolean {
  if (!previous.etag || !current.etag) {
    return true;
  }
  if (previous.etag !== current.etag) {
    return true;
  }
  return (
    previous.contentLength !== undefined &&
    current.contentLength !== undefined &&
    previous.contentLength !== current.contentLength
  );
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new Error("Canceled.");
  }
}

function formatByteProgress(progress: ByteProgress): string {
  return progress.total === undefined
    ? formatBytes(progress.done)
    : formatBytes(progress.done) + " / " + formatBytes(progress.total);
}

function operationDetailStatusForTransfer(transfer: TransferItem): OperationDetail["status"] {
  if (transfer.status === "succeeded") {
    return "succeeded";
  }
  if (transfer.status === "skipped") {
    return "skipped";
  }
  if (transfer.status === "canceled") {
    return "canceled";
  }
  return "failed";
}

function queuedCancelMessage(kind: TransferItem["kind"]): string {
  return kind === "upload"
    ? "Canceled before upload started."
    : "Canceled before download started.";
}

function successfulDeleteOutcomes(keys: string[]): DeleteObjectOutcome[] {
  return keys.map((key) => ({
    key,
    status: "succeeded",
    message: "Deleted current version.",
  }));
}

function rememberUploadRetryItem(
  context: Extract<OperationRetryContext, { kind: "upload" }>,
  item: UploadPlanItem,
): UploadPlanItem {
  if (
    !context.attemptedItems.some(
      (attempted) => attempted.path === item.path && attempted.key === item.key,
    )
  ) {
    context.attemptedItems.push(item);
  }
  return item;
}

function rememberRenameRetryItem(
  context: Extract<OperationRetryContext, { kind: "rename" }> | undefined,
  item: RenamePlanItem,
): RenamePlanItem {
  context?.attemptedItems.push(item);
  return item;
}

async function discoverUploadItems(
  request: UploadRequest,
  signal: AbortSignal,
): Promise<UploadPlanItem[]> {
  const items: UploadPlanItem[] = [];
  for (const path of request.paths) {
    if (signal.aborted) {
      break;
    }
    for await (const item of uploadItemsForPath(path, request.prefix, signal)) {
      items.push(item);
    }
  }
  return items;
}

async function* uploadItemsForPath(
  rootPath: string,
  prefix: string,
  signal: AbortSignal,
): AsyncGenerator<UploadPlanItem> {
  const entry = await lstat(rootPath);
  if (entry.isFile()) {
    yield {
      path: rootPath,
      key: remoteUploadKey(prefix, basename(rootPath)),
      size: entry.size,
    };
    return;
  }
  if (!entry.isDirectory()) {
    throw new Error("Upload paths must be regular files or directories.");
  }
  yield* walkUploadDirectory(rootPath, dirname(rootPath), prefix, signal);
}

async function* walkUploadDirectory(
  directory: string,
  baseDirectory: string,
  prefix: string,
  signal: AbortSignal,
): AsyncGenerator<UploadPlanItem> {
  if (signal.aborted) {
    return;
  }
  const entries = (await readdir(directory, { withFileTypes: true })).sort((left, right) =>
    left.name.localeCompare(right.name),
  );
  for (const entry of entries) {
    if (signal.aborted) {
      return;
    }
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      yield* walkUploadDirectory(path, baseDirectory, prefix, signal);
      continue;
    }
    if (!entry.isFile()) {
      continue;
    }
    const file = await lstat(path);
    yield {
      path,
      key: remoteUploadKey(prefix, localPathToRemoteRelative(baseDirectory, path)),
      size: file.size,
    };
  }
}

function localPathToRemoteRelative(baseDirectory: string, path: string): string {
  return relative(baseDirectory, path).split(sep).filter(Boolean).join("/");
}

function remoteUploadKey(prefix: string, relativeKey: string): string {
  const cleanRelativeKey = relativeKey.replace(/^\/+/u, "");
  if (!cleanRelativeKey) {
    throw new Error("Upload object key must not be empty.");
  }
  if (!prefix) {
    return cleanRelativeKey;
  }
  return `${prefix.endsWith("/") ? prefix : `${prefix}/`}${cleanRelativeKey}`;
}

async function resolveUploadTarget(
  adapter: S3Adapter,
  request: UploadRequest,
  key: string,
  signal: AbortSignal,
): Promise<
  { status: "upload" } | { status: "skip"; message: string } | { status: "cancel"; message: string }
> {
  if (request.conflictPolicy === "overwrite") {
    return { status: "upload" };
  }
  try {
    await adapter.headObject(request.connectionId, request.bucket, key, false, {
      abortSignal: signal,
    });
  } catch (error) {
    const normalized = normalizeError(error, "head destination object");
    if (normalized.category === "not-found") {
      return { status: "upload" };
    }
    throw error;
  }
  if (request.conflictPolicy === "skip") {
    return { status: "skip", message: "Skipped existing remote object." };
  }
  return { status: "cancel", message: "Canceled because the remote object already exists." };
}

async function resolveDownloadTarget(
  destinationRoot: string,
  key: string,
  stripPrefix: string,
  policy: DownloadRequest["conflictPolicy"],
  destinationKind: NonNullable<DownloadRequest["destinationKind"]>,
  preferredPath?: string,
): Promise<DownloadTargetResolution> {
  const parts = localRelativePathForKey(key, stripPrefix);
  const basePath = destinationKind === "file" ? destinationRoot : join(destinationRoot, ...parts);
  if (preferredPath && !(await pathExists(preferredPath))) {
    return { status: "download", path: preferredPath };
  }
  const existing = await lstatIfExists(basePath);
  if (!existing) {
    return { status: "download", path: basePath };
  }
  if (policy === "overwrite") {
    if (!existing.isFile()) {
      throw new Error("Local destination already exists and is not a regular file.");
    }
    return { status: "download", path: basePath };
  }
  if (policy === "ask") {
    throw new Error("Local file already exists and no conflict policy was selected.");
  }
  if (policy === "skip") {
    return { status: "skip", message: "Skipped existing local file." };
  }
  if (policy === "cancel") {
    return { status: "cancel", message: "Canceled because the local file already exists." };
  }
  for (let index = 1; index < 10_000; index += 1) {
    const renamed = localConflictRenamePath(basePath, index);
    if (!(await pathExists(renamed))) {
      return { status: "download", path: renamed };
    }
  }
  throw new Error("Could not find a non-conflicting local file name.");
}

async function pathExists(path: string): Promise<boolean> {
  return lstatIfExists(path).then((entry) => Boolean(entry));
}

async function lstatIfExists(path: string): Promise<Stats | undefined> {
  return lstat(path).catch((error: unknown) => {
    if (isMissingFileError(error)) {
      return undefined;
    }
    throw error;
  });
}

function localConflictRenamePath(basePath: string, index: number): string {
  const directory = dirname(basePath);
  const name = basename(basePath);
  const extension = extname(name);
  const stem = extension ? name.slice(0, -extension.length) : name;
  return join(directory, stem + " (" + index + ")" + extension);
}

function normalizeTagEditInput(input: unknown): TagEditInput {
  if (!isRecord(input)) {
    throw new Error("Tag edit input must be an object.");
  }
  return {
    connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
    key: normalizeObjectKey(input.key),
    tags: normalizeStringRecord(input.tags, "Tags", { rejectEmptyKeys: false }),
  };
}

function normalizeDownloadInput(input: unknown): DownloadRequest {
  if (!isRecord(input)) {
    throw new Error("Download input must be an object.");
  }
  const request: DownloadRequest = {
    connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
    keys: normalizeObjectKeyArray(input.keys, "Download keys"),
    prefixes: normalizePrefixArray(input.prefixes, "Download prefixes"),
    conflictPolicy: normalizeConflictPolicy(input.conflictPolicy),
  };
  const destination = normalizeOptionalDownloadDestination(input.destination);
  if (destination) {
    request.destination = destination;
  }
  const destinationKind = normalizeDownloadDestinationKind(input.destinationKind);
  if (destinationKind) {
    request.destinationKind = destinationKind;
  }
  if (request.keys.length === 0 && request.prefixes.length === 0) {
    throw new Error("Download request must include at least one key or prefix.");
  }
  return request;
}

function normalizeUploadInput(input: unknown): UploadRequest {
  if (!isRecord(input)) {
    throw new Error("Upload input must be an object.");
  }
  const request: UploadRequest = {
    connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
    prefix: normalizeUploadPrefix(input.prefix),
    paths: normalizeUploadPathArray(input.paths),
    conflictPolicy: normalizeRemoteConflictPolicy(input.conflictPolicy),
  };
  if (request.paths.length === 0) {
    throw new Error("Upload request must include at least one local path.");
  }
  return request;
}

function normalizeDeleteInput(input: unknown): DeleteInput {
  if (!isRecord(input)) {
    throw new Error("Delete input must be an object.");
  }
  const request: DeleteInput = {
    connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
    keys: normalizeObjectKeyArray(input.keys, "Delete keys"),
    prefixes: normalizePrefixArray(input.prefixes, "Delete prefixes"),
  };
  if (request.keys.length === 0 && request.prefixes.length === 0) {
    throw new Error("Delete request must include at least one key or prefix.");
  }
  return request;
}

function normalizeRenamePlan(input: unknown): RenamePlan {
  if (!isRecord(input)) {
    throw new Error("Rename plan must be an object.");
  }
  const plan: RenamePlan = {
    operation: normalizeRemoteCopyMode(input.operation),
    sourceBucket: normalizeRequiredString(input.sourceBucket, "Source bucket"),
    destinationBucket: normalizeRequiredString(input.destinationBucket, "Destination bucket"),
    remoteConflictPolicy: normalizeRemoteConflictPolicy(input.remoteConflictPolicy),
    items: normalizeRenamePlanItems(input.items),
    requiresMultipartCopy: normalizeRequiredBoolean(
      input.requiresMultipartCopy,
      "Requires multipart copy",
    ),
    warning: normalizeRequiredString(input.warning, "Rename warning"),
  };
  const sourcePrefix = normalizeOptionalPlanString(input.sourcePrefix, "Source prefix");
  if (sourcePrefix !== undefined) {
    plan.sourcePrefix = sourcePrefix;
  }
  const destinationPrefix = normalizeOptionalPlanString(
    input.destinationPrefix,
    "Destination prefix",
  );
  if (destinationPrefix !== undefined) {
    plan.destinationPrefix = destinationPrefix;
  }
  const prefixItems = normalizeRenamePrefixPlanItems(input.prefixItems);
  if (prefixItems !== undefined) {
    plan.prefixItems = prefixItems;
  }
  const shouldDeleteOriginals = plan.operation === "move";
  if (plan.items.some((item) => item.deleteOriginalAfterCopy !== shouldDeleteOriginals)) {
    throw new Error("Rename item delete behavior must match the remote copy operation.");
  }
  if (plan.items.length === 0 && (plan.prefixItems?.length ?? 0) === 0) {
    throw new Error("Rename plan must include at least one object or prefix.");
  }
  return plan;
}

function normalizeRenamePlanItems(value: unknown): RenamePlanItem[] {
  if (!Array.isArray(value)) {
    throw new Error("Rename items must be an array.");
  }
  return value.map((item) => {
    if (!isRecord(item)) {
      throw new Error("Rename items must contain only objects.");
    }
    const normalized: RenamePlanItem = {
      sourceKey: normalizeObjectKey(item.sourceKey),
      destinationKey: normalizeDestinationObjectKey(item.destinationKey),
      deleteOriginalAfterCopy: normalizeDeleteOriginalAfterCopy(item.deleteOriginalAfterCopy),
    };
    const size = normalizeOptionalObjectSize(item.size);
    if (size !== undefined) {
      normalized.size = size;
    }
    return normalized;
  });
}

function normalizeRemoteCopyMode(value: unknown): RenamePlan["operation"] {
  if (value === undefined) {
    return "move";
  }
  if (value !== "copy" && value !== "move") {
    throw new Error("Remote copy operation is invalid.");
  }
  return value;
}

function normalizeRenamePrefixPlanItems(value: unknown): RenamePrefixPlanItem[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new Error("Rename prefix items must be an array.");
  }
  return value.map((item) => {
    if (!isRecord(item)) {
      throw new Error("Rename prefix items must contain only objects.");
    }
    return {
      sourcePrefix: normalizeRequiredSourcePrefix(item.sourcePrefix),
      destinationPrefix: normalizeRequiredPrefix(item.destinationPrefix, "Destination prefix"),
    };
  });
}

function normalizeMetadataRewriteInput(input: unknown): MetadataRewriteInput {
  if (!isRecord(input)) {
    throw new Error("Metadata rewrite input must be an object.");
  }
  return {
    connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
    key: normalizeObjectKey(input.key),
    storageClass: normalizeOptionalString(input.storageClass),
    contentType: normalizeOptionalString(input.contentType),
    contentDisposition: normalizeOptionalString(input.contentDisposition),
    contentEncoding: normalizeOptionalString(input.contentEncoding),
    cacheControl: normalizeOptionalString(input.cacheControl),
    userMetadata: normalizeStringRecord(input.userMetadata, "User metadata", {
      rejectEmptyKeys: true,
      trimKeys: true,
      caseInsensitiveKeys: true,
      normalizeKey: normalizeUserMetadataKey,
    }),
  };
}

function normalizeRequiredString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must not be empty.`);
  }
  return trimmed;
}

function normalizeObjectKey(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Object key must be a string.");
  }
  if (value.length === 0) {
    throw new Error("Object key must not be empty.");
  }
  return value;
}

function normalizeDestinationObjectKey(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Destination object key must be a string.");
  }
  if (value.length === 0) {
    throw new Error("Destination object key must not be empty.");
  }
  return value;
}

function normalizeRequiredPrefix(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  return value;
}

function normalizeRequiredSourcePrefix(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Source prefix must be a string.");
  }
  if (value.length === 0) {
    throw new Error("Source prefix must not be empty.");
  }
  return value;
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

function normalizeOptionalDownloadDestination(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error("Download destination must be a string.");
  }
  return value.trim() ? value : undefined;
}

function normalizeUploadPrefix(value: unknown): string {
  if (value === undefined) {
    return "";
  }
  if (typeof value !== "string") {
    throw new Error("Upload prefix must be a string.");
  }
  return value.replace(/^\/+/u, "");
}

function normalizeUploadPathArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new Error("Upload paths must be an array.");
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new Error("Upload paths must contain only strings.");
    }
    if (!item.trim()) {
      throw new Error("Upload paths must not contain empty paths.");
    }
    return item;
  });
}

function normalizeConflictPolicy(value: unknown): ConflictPolicy {
  if (
    value !== "ask" &&
    value !== "overwrite" &&
    value !== "skip" &&
    value !== "rename" &&
    value !== "cancel"
  ) {
    throw new Error("Download conflict policy is invalid.");
  }
  return value;
}

function normalizeRemoteConflictPolicy(value: unknown): RemoteConflictPolicy {
  if (value !== "overwrite" && value !== "skip" && value !== "cancel") {
    throw new Error("Remote conflict policy is invalid.");
  }
  return value;
}

function normalizeDownloadDestinationKind(value: unknown): DownloadRequest["destinationKind"] {
  if (value === undefined) {
    return undefined;
  }
  if (value !== "directory" && value !== "file") {
    throw new Error("Download destination kind is invalid.");
  }
  return value;
}

function normalizeOptionalPlanString(value: unknown, label: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  if (!value.trim()) {
    throw new Error(`${label} must not be empty.`);
  }
  return value;
}

function normalizeOptionalObjectSize(value: unknown): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error("Object size must be a non-negative number.");
  }
  return value;
}

function providerNonNegativeNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function providerString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function normalizeOptionalProviderString(value: unknown): string | undefined {
  const normalized = providerString(value)?.trim();
  return normalized || undefined;
}

function normalizeRequiredBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean.`);
  }
  return value;
}

function normalizeDeleteOriginalAfterCopy(value: unknown): boolean {
  if (typeof value !== "boolean") {
    throw new Error("Rename items must declare whether to delete the original after copy.");
  }
  return value;
}

function normalizeStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array.`);
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new Error(`${label} must contain only strings.`);
    }
    return item;
  });
}

function normalizePrefixArray(value: unknown, label: string): string[] {
  return normalizeStringArray(value, label).map((item) => {
    if (item.length === 0) {
      throw new Error(`${label} must not contain empty prefixes.`);
    }
    return item;
  });
}

function normalizeObjectKeyArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array.`);
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new Error(`${label} must contain only strings.`);
    }
    if (item.length === 0) {
      throw new Error(`${label} must not contain empty object keys.`);
    }
    return item;
  });
}

function normalizeStringRecord(
  value: unknown,
  label: string,
  options: {
    rejectEmptyKeys: boolean;
    trimKeys?: boolean;
    caseInsensitiveKeys?: boolean;
    normalizeKey?(key: string): string;
  },
): Record<string, string> {
  if (!isRecord(value)) {
    throw new Error(`${label} must be an object.`);
  }
  const seenKeys = new Set<string>();
  const entries = Object.entries(value).map(([key, entryValue]) => {
    if (typeof entryValue !== "string") {
      throw new Error(`${label} values must be strings.`);
    }
    const trimmedKey = options.trimKeys ? key.trim() : key;
    const normalizedKey = options.normalizeKey ? options.normalizeKey(trimmedKey) : trimmedKey;
    if (options.rejectEmptyKeys && !normalizedKey) {
      throw new Error(`${label} keys must not be empty.`);
    }
    const comparableKey = options.caseInsensitiveKeys ? normalizedKey.toLowerCase() : normalizedKey;
    if (comparableKey && seenKeys.has(comparableKey)) {
      throw new Error(`${label} keys are case-insensitive and must be unique.`);
    }
    seenKeys.add(comparableKey);
    return [normalizedKey, entryValue] as const;
  });
  return Object.fromEntries(entries);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

async function bodyToReadable(body: unknown): Promise<NodeJS.ReadableStream> {
  if (body instanceof Readable) {
    return body;
  }
  if (isWebReadableStream(body)) {
    return Readable.fromWeb(body);
  }
  if (isStreamingBlobLike(body)) {
    return Readable.fromWeb(body.stream());
  }
  if (Buffer.isBuffer(body)) {
    return Readable.from([body]);
  }
  if (body instanceof Uint8Array) {
    return Readable.from([body]);
  }
  if (body instanceof ArrayBuffer) {
    return Readable.from([Buffer.from(body)]);
  }
  if (ArrayBuffer.isView(body)) {
    return Readable.from([Buffer.from(body.buffer, body.byteOffset, body.byteLength)]);
  }
  if (typeof body === "string") {
    return Readable.from([body]);
  }
  if (isAsyncIterable(body)) {
    return Readable.from(body);
  }
  if (isIterable(body)) {
    return Readable.from(body);
  }
  throw new Error("Provider did not return a readable object body.");
}

function isWebReadableStream(body: unknown): body is NodeReadableStream {
  return Boolean(
    body &&
    typeof body === "object" &&
    typeof (body as { getReader?: unknown }).getReader === "function",
  );
}

function isStreamingBlobLike(body: unknown): body is { stream: () => NodeReadableStream } {
  return Boolean(
    body && typeof body === "object" && typeof (body as { stream?: unknown }).stream === "function",
  );
}

function isAsyncIterable(body: unknown): body is AsyncIterable<unknown> {
  return Boolean(
    body &&
    (typeof body === "object" || typeof body === "function") &&
    typeof (body as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === "function",
  );
}

function isIterable(body: unknown): body is Iterable<unknown> {
  return Boolean(
    body &&
    (typeof body === "object" || typeof body === "function") &&
    typeof (body as { [Symbol.iterator]?: unknown })[Symbol.iterator] === "function",
  );
}

function progressTransform(onProgress: (bytes: number) => void): Transform {
  return new Transform({
    writableObjectMode: true,
    transform(chunk: unknown, _encoding, callback) {
      const buffer = downloadChunkToBuffer(chunk);
      if (!buffer) {
        callback(new Error("Provider returned unsupported object body chunk."));
        return;
      }
      onProgress(buffer.byteLength);
      callback(undefined, buffer);
    },
  });
}

function downloadChunkToBuffer(chunk: unknown): Buffer | undefined {
  if (Buffer.isBuffer(chunk)) {
    return chunk;
  }
  if (typeof chunk === "string") {
    return Buffer.from(chunk);
  }
  if (chunk instanceof Uint8Array) {
    return Buffer.from(chunk);
  }
  if (chunk instanceof ArrayBuffer) {
    return Buffer.from(chunk);
  }
  if (ArrayBuffer.isView(chunk)) {
    return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  }
  return undefined;
}

async function fsyncFile(path: string): Promise<void> {
  const handle = await open(path, "r");
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function fsyncDirectory(path: string): Promise<void> {
  const handle = await open(path, "r").catch(() => undefined);
  if (!handle) {
    return;
  }
  try {
    await handle.sync().catch(() => undefined);
  } finally {
    await handle.close().catch(() => undefined);
  }
}

async function verifyDownload(
  path: string,
  etag: string | undefined,
  expectedLength: number | undefined,
  checksum?: Record<string, string | undefined>,
): Promise<void> {
  const actual = await stat(path);
  if (expectedLength !== undefined && actual.size !== expectedLength) {
    throw new Error(
      "Downloaded byte count " + actual.size + " did not match expected " + expectedLength + ".",
    );
  }
  const decision = integrityDecision({ etag, checksum });
  if (decision === "checksum") {
    const result = await verifyAdditionalChecksum(path, checksum!);
    if (!result.ok) {
      await rm(path, { force: true });
      throw new Error("Downloaded file failed " + result.algorithm + " checksum verification.");
    }
    return;
  }
  if (decision !== "single-part-md5" || !isSinglePartMd5Etag(etag)) {
    return;
  }
  const digest = await hashFile(path, "md5", "hex");
  const expected = etag?.replaceAll('"', "").toLowerCase();
  if (digest !== expected) {
    await rm(path, { force: true });
    throw new Error("Downloaded file failed single-part MD5 ETag verification.");
  }
}

async function verifyAdditionalChecksum(
  path: string,
  checksum: Record<string, string | undefined>,
): Promise<{ ok: true } | { ok: false; algorithm: string }> {
  const checks = [
    ["sha256", checksum.sha256] as const,
    ["sha1", checksum.sha1] as const,
    ["crc32c", checksum.crc32c] as const,
    ["crc32", checksum.crc32] as const,
  ].filter((entry): entry is [DownloadChecksumAlgorithm, string] => Boolean(entry[1]));
  for (const [algorithm, expected] of checks) {
    const actual = await checksumFile(path, algorithm);
    if (actual !== expected) {
      return { ok: false, algorithm };
    }
  }
  return { ok: true };
}

type DownloadChecksumAlgorithm = "sha256" | "sha1" | "crc32c" | "crc32";

async function checksumFile(path: string, algorithm: DownloadChecksumAlgorithm): Promise<string> {
  if (algorithm === "sha256" || algorithm === "sha1") {
    return hashFile(path, algorithm, "base64");
  }
  const table = algorithm === "crc32c" ? CRC32C_TABLE : CRC32_TABLE;
  let crc = 0xffffffff;
  for await (const chunk of createReadStream(path)) {
    const buffer = chunk as Buffer;
    for (const byte of buffer) {
      crc = (crc >>> 8) ^ table[(crc ^ byte) & 0xff]!;
    }
  }
  const result = Buffer.allocUnsafe(4);
  result.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 0);
  return result.toString("base64");
}

async function hashFile(
  path: string,
  algorithm: "md5" | "sha1" | "sha256",
  encoding: "hex" | "base64",
): Promise<string> {
  const hash = createHash(algorithm);
  await pipeline(createReadStream(path), hash);
  return hash.digest(encoding);
}

function definedDownloadChecksum(
  input: Record<string, unknown>,
): Record<string, string> | undefined {
  const entries: [string, string][] = [];
  for (const [key, value] of Object.entries(input)) {
    const checksum = normalizeOptionalProviderString(value);
    if (checksum) {
      entries.push([key, checksum]);
    }
  }
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function makeCrcTable(polynomial: number): readonly number[] {
  const table: number[] = [];
  for (let byte = 0; byte < 256; byte += 1) {
    let crc = byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ polynomial : crc >>> 1;
    }
    table.push(crc >>> 0);
  }
  return table;
}

const CRC32_TABLE = makeCrcTable(0xedb88320);
const CRC32C_TABLE = makeCrcTable(0x82f63b78);
