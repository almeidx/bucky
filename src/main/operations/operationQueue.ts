import type { OperationId, OperationReport, TransferId, TransferItem } from "../../shared/types.js";
import type { OperationReportArchive } from "../reports/operationReportArchive.js";
import type { Logger } from "../logging/logger.js";
import type { DownloadPartialRegistry } from "./operationQueueDownloadRunner.js";
import { OperationQueueRuntime, type OperationQueueChange } from "./operationQueueRuntime.js";
import {
  startDeleteOperation,
  startDownloadOperation,
  startMetadataRewriteOperation,
  startRenameOperation,
  startTagEditOperation,
  startUploadOperation,
} from "./operationQueueStarters.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

type ChangeListener = (change?: OperationQueueChange) => void;

export class OperationQueue {
  readonly transfers: TransferItem[];
  readonly reports: OperationReport[];
  private readonly runtime: OperationQueueRuntime;

  constructor(
    adapter: S3Adapter,
    logger: Logger,
    partialRegistry?: DownloadPartialRegistry,
    reportArchive?: OperationReportArchive,
    historyDirectory?: string,
  ) {
    this.runtime = new OperationQueueRuntime({
      adapter,
      logger,
      partialRegistry,
      reportArchive,
      historyDirectory,
      retryStarters: {
        startDelete: (input) => this.startDelete(input),
        startRename: (connectionId, plan) => this.startRename(connectionId, plan),
        startTagEdit: (input) => this.startTagEdit(input),
        startMetadataRewrite: (input) => this.startMetadataRewrite(input),
      },
    });
    this.transfers = this.runtime.transfers;
    this.reports = this.runtime.reports;
  }

  onChange(listener: ChangeListener): () => void {
    return this.runtime.onChange(listener);
  }

  async startDownload(request: unknown): Promise<OperationReport> {
    return startDownloadOperation(this.runtime.hostContext(), request);
  }

  async startUpload(request: unknown): Promise<OperationReport> {
    return startUploadOperation(this.runtime.hostContext(), request);
  }

  async startDelete(input: unknown): Promise<OperationReport> {
    return startDeleteOperation(this.runtime.hostContext(), input);
  }

  async startRename(connectionId: unknown, plan: unknown): Promise<OperationReport> {
    return startRenameOperation(this.runtime.hostContext(), connectionId, plan);
  }

  async startTagEdit(input: unknown): Promise<OperationReport> {
    return startTagEditOperation(this.runtime.hostContext(), input);
  }

  async startMetadataRewrite(input: unknown): Promise<OperationReport> {
    return startMetadataRewriteOperation(this.runtime.hostContext(), input);
  }

  cancelTransfer(id: TransferId): void {
    this.runtime.cancelTransfer(id);
  }

  cancelOperation(id: OperationId): void {
    this.runtime.cancelOperation(id);
  }

  async shutdown(): Promise<void> {
    await this.runtime.shutdown();
  }

  async cleanupIncompletePartFiles(): Promise<number> {
    return this.runtime.cleanupIncompletePartFiles();
  }

  async retryTransfer(id: TransferId): Promise<OperationReport> {
    return this.runtime.retryTransfer(id);
  }

  async retryOperation(id: OperationId): Promise<OperationReport> {
    return this.runtime.retryOperation(id);
  }

  reportDetails(id: OperationId) {
    return this.runtime.reportDetails(id);
  }

  pruneReportArchives(ids: ReadonlySet<OperationId>): void {
    this.runtime.pruneReportArchives(ids);
  }

  updateReportSummary(report: OperationReport, summary: string): void {
    this.runtime.updateReportSummary(report, summary);
  }
}
