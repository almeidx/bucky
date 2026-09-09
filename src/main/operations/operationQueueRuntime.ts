import type { OperationId, OperationReport, TransferId, TransferItem } from "../../shared/types.js";
import { type Logger, warnBestEffort, type WarningLogger } from "../logging/logger.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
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

  constructor(private readonly options: OperationQueueRuntimeOptions) {
    this.listeners = new OperationQueueRuntimeListeners(options.logger);
    this.lifecycle = {
      transfers: this.transfers,
      downloadContexts: this.downloadContexts,
      reports: this.reports,
      operationControllers: this.operationControllers,
      abortControllers: this.abortControllers,
      partialRegistry: options.partialRegistry,
      logger: options.logger,
      emit: () => this.emit(),
    };
    this.records = new OperationQueueRuntimeRecords({
      transfers: this.transfers,
      reports: this.reports,
      operationControllers: this.operationControllers,
      operationContexts: this.operationContexts,
      logger: options.logger,
      emit: () => this.emit(),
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
      emit: () => this.emit(),
      limiter: this.limiter,
      operationContexts: this.operationContexts,
      partialRegistry: this.options.partialRegistry,
      records: this.records,
      reports: this.reports,
      retryStarters: this.options.retryStarters,
      transfers: this.transfers,
      uploadContexts: this.uploadContexts,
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
  }

  async cleanupIncompletePartFiles(): Promise<number> {
    return cleanupRuntimeIncompletePartFiles(this.lifecycle);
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

  private emit(): void {
    this.listeners.emit();
  }
}

export type OperationQueueChangeListener = () => void;

export class OperationQueueRuntimeListeners {
  private readonly listeners = new Set<OperationQueueChangeListener>();

  constructor(private readonly logger: WarningLogger) {}

  onChange(listener: OperationQueueChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (error) {
        warnBestEffort(this.logger, "Operation queue listener failed", error);
      }
    }
  }
}
