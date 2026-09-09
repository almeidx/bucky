import { TERMINAL_TRANSFER_LIMIT, TERMINAL_REPORT_LIMIT } from "../../shared/constants.js";
import type { OperationId, OperationReport, TransferId, TransferItem } from "../../shared/types.js";
import { type Logger, warnBestEffort, type WarningLogger } from "../logging/logger.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import { OperationReportArchive } from "../reports/operationReportArchive.js";
import { OperationQueueHistory } from "./operationQueueHistory.js";
import { cleanupIncompleteDownloadPartFiles } from "./operationQueueCleanup.js";
import { isTerminalOperationStatus } from "./operationQueueReportState.js";
import { ConnectionOperationLimiter } from "./connectionOperationLimiter.js";
import type {
  DownloadPartialRegistry,
  DownloadTransferContext,
} from "./operationQueueDownloadRunner.js";
import { createRetryHost, type OperationQueueHostContext } from "./operationQueueHosts.js";
import {
  retryOperation as retryOperationReport,
  retryTransfer as retryTransferItem,
} from "./operationQueueRetry.js";
import type { OperationRetryContext } from "./operationQueueRetryTypes.js";
import {
  createOperationQueueRuntimeHostContext,
  type OperationQueueRetryStarters,
} from "./operationQueueRuntimeHostContext.js";
import {
  cancelRuntimeOperation,
  cancelRuntimeTransfer,
  cleanupRuntimeIncompletePartFiles,
  type OperationQueueRuntimeLifecycleState,
  shutdownRuntimeOperations,
} from "./operationQueueRuntimeLifecycle.js";
import { OperationQueueRuntimeRecords } from "./operationQueueRuntimeRecords.js";
import type { UploadRetryContext } from "./operationQueueUploadOperation.js";

interface OperationQueueRuntimeOptions {
  adapter: S3Adapter;
  logger: Logger;
  partialRegistry?: DownloadPartialRegistry;
  retryStarters: OperationQueueRetryStarters;
  reportArchive?: OperationReportArchive;
  historyDirectory?: string;
}

export class OperationQueueRuntime {
  readonly transfers: TransferItem[] = [];
  readonly reports: OperationReport[] = [];

  private readonly limiter = new ConnectionOperationLimiter();
  private readonly operationControllers = new Map<OperationId, AbortController>();
  private readonly abortControllers = new Map<TransferId, AbortController>();
  private readonly downloadContexts = new Map<TransferId, DownloadTransferContext>();
  private readonly uploadContexts = new Map<TransferId, UploadRetryContext>();
  private readonly operationContexts = new Map<OperationId, OperationRetryContext>();
  private readonly listeners: OperationQueueRuntimeListeners;
  private readonly lifecycle: OperationQueueRuntimeLifecycleState;
  private readonly records: OperationQueueRuntimeRecords;
  private readonly archive: OperationReportArchive;
  private readonly history: OperationQueueHistory;
  private retentionError?: Error;

  constructor(private readonly options: OperationQueueRuntimeOptions) {
    this.archive = options.reportArchive ?? new OperationReportArchive();
    this.history = new OperationQueueHistory(options.historyDirectory);
    this.listeners = new OperationQueueRuntimeListeners(options.logger);
    this.lifecycle = {
      transfers: this.transfers,
      downloadContexts: this.downloadContexts,
      reports: this.reports,
      operationControllers: this.operationControllers,
      abortControllers: this.abortControllers,
      partialRegistry: options.partialRegistry,
      logger: options.logger,
      emit: (change) => this.emit(change),
    };
    this.records = new OperationQueueRuntimeRecords({
      transfers: this.transfers,
      reports: this.reports,
      operationControllers: this.operationControllers,
      operationContexts: this.operationContexts,
      archive: this.archive,
      beforeCreateReport: () => {
        if (this.retentionError) throw this.retentionError;
      },
      rememberFailedDetail: (id, detail) => this.history.rememberFailedDetail(id, detail),
      logger: options.logger,
      emit: (change) => this.emit(change),
    });
  }

  onChange(listener: OperationQueueChangeListener): () => void {
    return this.listeners.onChange(listener);
  }

  hostContext(): OperationQueueHostContext {
    return createOperationQueueRuntimeHostContext({
      adapter: this.options.adapter,
      abortControllers: this.abortControllers,
      downloadContexts: this.downloadContexts,
      emit: (change) => this.emit(change),
      limiter: this.limiter,
      operationContexts: this.operationContexts,
      partialRegistry: this.options.partialRegistry,
      records: this.records,
      reports: this.reports,
      retryStarters: this.options.retryStarters,
      transfers: this.transfers,
      uploadContexts: this.uploadContexts,
      trackTransfer: (id) => {
        const transfer = this.transfers.find((item) => item.id === id);
        if (transfer) this.records.trackTransfer(transfer);
      },
      settleTransfer: (id) => {
        const transfer = this.transfers.find((item) => item.id === id);
        if (transfer) this.records.updateTransferProgress(transfer);
        this.retainHistory();
      },
      uploadRetryContext: (id, input) => {
        let failedCount = 0;
        const history = this.history;
        return {
          kind: "upload",
          input,
          attemptedItems: [],
          rememberFailedItem: (item) => {
            history.rememberUpload(id, item);
            failedCount += 1;
          },
          failedItems: async function* () {
            let count = 0;
            if (failedCount === 0) return;
            for await (const item of history.uploads(id)) {
              count += 1;
              yield item;
            }
            if (count !== failedCount) throw new Error("The upload retry history is incomplete.");
          },
        };
      },
      failedReportDetails: (id) => this.history.failedDetails(id),
    });
  }

  cancelTransfer(id: TransferId): void {
    cancelRuntimeTransfer(this.lifecycle, id);
  }

  cancelOperation(id: OperationId): void {
    cancelRuntimeOperation(this.lifecycle, id);
  }

  async shutdown(): Promise<void> {
    await shutdownRuntimeOperations(this.lifecycle);
    await this.cleanupArchivedDownloads();
  }

  async cleanupIncompletePartFiles(): Promise<number> {
    return (
      (await cleanupRuntimeIncompletePartFiles(this.lifecycle)) +
      (await this.cleanupArchivedDownloads())
    );
  }

  async *reportDetails(id: OperationId) {
    const report = this.reports.find((item) => item.id === id);
    if (report && !report.detailsArchived) {
      yield* report.details;
    } else {
      yield* this.archive.details(id);
    }
  }

  pruneReportArchives(ids: ReadonlySet<OperationId>): void {
    this.archive.prune(new Set([...ids, ...this.reports.map((report) => report.id)]));
  }

  private async cleanupArchivedDownloads(): Promise<number> {
    let removed = 0;
    for await (const { transfer, context } of this.history.downloads()) {
      removed += await cleanupIncompleteDownloadPartFiles({
        transfers: [transfer],
        downloadContexts: new Map([[transfer.id, context]]),
        partialRegistry: this.options.partialRegistry,
        logger: this.options.logger,
      });
    }
    return removed;
  }

  async retryTransfer(id: TransferId): Promise<OperationReport> {
    return retryTransferItem(createRetryHost(this.hostContext()), id);
  }

  async retryOperation(id: OperationId): Promise<OperationReport> {
    return retryOperationReport(createRetryHost(this.hostContext()), id);
  }

  updateReportSummary(report: OperationReport, summary: string): void {
    this.records.updateReportSummary(report, summary);
  }

  private emit(change: OperationQueueChange = "change"): void {
    if (change !== "progress") this.retainHistory();
    this.listeners.emit(change);
  }

  private retainHistory(): void {
    let terminalTransfers = 0;
    for (let index = 0; index < this.transfers.length;) {
      const transfer = this.transfers[index]!;
      if (!isTerminalOperationStatus(transfer.status) || this.abortControllers.has(transfer.id)) {
        index += 1;
        continue;
      }
      if (transfer.status === "succeeded" || transfer.status === "skipped") {
        this.downloadContexts.delete(transfer.id);
        this.uploadContexts.delete(transfer.id);
      }
      if (++terminalTransfers <= TERMINAL_TRANSFER_LIMIT) {
        index += 1;
        continue;
      }
      const context = this.downloadContexts.get(transfer.id);
      if (context?.ownedPart) {
        if (this.retentionError) return;
        try {
          this.history.rememberDownload(transfer, context);
        } catch (error) {
          // Keep the ownership context in memory, stop producers, and reject new work
          // rather than discarding partial ownership or growing without a bound.
          this.retentionError = new Error(
            "Could not retain download cleanup history. Free disk space and restart Bucky before starting more operations.",
            { cause: error },
          );
          warnBestEffort(this.options.logger, this.retentionError.message, error);
          for (const controller of this.operationControllers.values()) controller.abort();
          for (const controller of this.abortControllers.values()) controller.abort();
          return;
        }
      }
      this.records.forgetTransfer(transfer);
      this.downloadContexts.delete(transfer.id);
      this.uploadContexts.delete(transfer.id);
      this.transfers.splice(index, 1);
    }
    let terminalReports = 0;
    for (let index = 0; index < this.reports.length;) {
      const report = this.reports[index]!;
      if (!isTerminalOperationStatus(report.status)) {
        index += 1;
        continue;
      }
      if (!report.retryable) this.operationContexts.delete(report.id);
      if (++terminalReports <= TERMINAL_REPORT_LIMIT) {
        index += 1;
        continue;
      }
      this.operationContexts.delete(report.id);
      this.reports.splice(index, 1);
    }
  }
}

export type OperationQueueChange = "progress" | "change" | "terminal";
export type OperationQueueChangeListener = (change?: OperationQueueChange) => void;

export class OperationQueueRuntimeListeners {
  private readonly listeners = new Set<OperationQueueChangeListener>();

  constructor(private readonly logger: WarningLogger) {}

  onChange(listener: OperationQueueChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(change: OperationQueueChange = "change"): void {
    for (const listener of this.listeners) {
      try {
        listener(change);
      } catch (error) {
        warnBestEffort(this.logger, "Operation queue listener failed", error);
      }
    }
  }
}
