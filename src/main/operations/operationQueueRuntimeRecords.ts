import { REPORT_DETAIL_PREVIEW_LIMIT } from "../../shared/constants.js";
import type { OperationQueueChange } from "./operationQueueRuntime.js";
import type {
  ConnectionId,
  OperationDetail,
  OperationId,
  OperationReport,
  TransferId,
  TransferItem,
} from "../../shared/types.js";
import { warnBestEffort, type Logger } from "../logging/logger.js";
import type { OperationReportArchive } from "../reports/operationReportArchive.js";
import type { OperationRetryContext } from "./operationQueueRetryTypes.js";
import {
  addOperationReportDetail,
  createQueuedOperationReport,
  failOperationReport,
  finishOperationReport,
  markOperationReportRunning,
  updateOperationReportSummary,
} from "./operationQueueReportState.js";
import {
  type ByteProgress,
  createQueuedTransfer,
  markTransferCanceled,
} from "./operationQueueTransferState.js";

export interface OperationQueueRuntimeRecordsState {
  transfers: TransferItem[];
  reports: OperationReport[];
  operationControllers: Map<OperationId, AbortController>;
  operationContexts: Map<OperationId, OperationRetryContext>;
  logger: Logger;
  archive?: OperationReportArchive;
  beforeCreateReport?(): void;
  rememberFailedDetail?(id: OperationId, detail: OperationDetail): void;
  emit(change?: OperationQueueChange): void;
}

export class OperationQueueRuntimeRecords {
  private readonly progress = new Map<OperationId, Map<TransferItem["kind"], TransferProgress>>();
  private readonly tracked = new Map<TransferId, OperationId>();
  constructor(private readonly state: OperationQueueRuntimeRecordsState) {}

  createReport(kind: OperationReport["kind"], summary: string): OperationReport {
    this.state.beforeCreateReport?.();
    const report = createQueuedOperationReport(kind, summary);
    this.state.operationControllers.set(report.id, new AbortController());
    this.state.reports.unshift(report);
    this.state.emit();
    return report;
  }

  operationSignal(report: OperationReport): AbortSignal {
    return this.state.operationControllers.get(report.id)!.signal;
  }

  markReportRunning(report: OperationReport): void {
    if (markOperationReportRunning(report)) {
      this.state.emit();
    }
  }

  markTransferCanceled(transfer: TransferItem, message: string): void {
    markTransferCanceled(transfer, message);
  }

  createTransfer(
    operationId: OperationId,
    kind: TransferItem["kind"],
    connectionId: ConnectionId,
    bucket: string,
    key: string,
  ): TransferItem {
    const transfer = createQueuedTransfer(operationId, kind, connectionId, bucket, key);
    this.state.transfers.unshift(transfer);
    this.trackTransfer(transfer);
    this.state.emit();
    return transfer;
  }

  addReportDetail(report: OperationReport, detail: OperationDetail): void {
    if (detail.status === "failed") this.state.rememberFailedDetail?.(report.id, detail);
    // Append before changing the preview: an archive failure must never silently lose a result.
    this.state.archive?.append(report.id, detail);
    addOperationReportDetail(report, detail, this.state.operationContexts.has(report.id));
    if (this.state.archive && report.details.length > REPORT_DETAIL_PREVIEW_LIMIT) {
      report.details.length = REPORT_DETAIL_PREVIEW_LIMIT;
      report.detailsArchived = true;
    }
    this.state.emit();
  }

  updateReportSummary(report: OperationReport, summary: string): void {
    if (updateOperationReportSummary(report, summary)) {
      this.state.emit("progress");
    }
  }

  transferByteProgress(operationId: OperationId, kind: TransferItem["kind"]): ByteProgress {
    const progress = this.progress.get(operationId)?.get(kind);
    if (!progress) return { done: 0 };
    for (const transfer of progress.active.keys()) this.updateTransferProgress(transfer);
    return { done: progress.done, total: progress.unknown === 0 ? progress.total : undefined };
  }

  trackTransfer(transfer: TransferItem): void {
    if (this.tracked.get(transfer.id) === transfer.operationId) return;
    this.tracked.set(transfer.id, transfer.operationId);
    let kinds = this.progress.get(transfer.operationId);
    if (!kinds) this.progress.set(transfer.operationId, (kinds = new Map()));
    let progress = kinds.get(transfer.kind);
    if (!progress)
      kinds.set(transfer.kind, (progress = { done: 0, total: 0, unknown: 0, active: new Map() }));
    progress.unknown += 1;
    progress.active.set(transfer, { done: 0 });
    this.updateTransferProgress(transfer);
  }

  updateTransferProgress(transfer: TransferItem): void {
    const progress = this.progress.get(transfer.operationId)?.get(transfer.kind);
    const previous = progress?.active.get(transfer);
    if (!progress || !previous) return;
    progress.done += transfer.bytesDone - previous.done;
    progress.total += (transfer.bytesTotal ?? 0) - (previous.total ?? 0);
    progress.unknown +=
      Number(transfer.bytesTotal === undefined) - Number(previous.total === undefined);
    progress.active.set(transfer, { done: transfer.bytesDone, total: transfer.bytesTotal });
    if (["succeeded", "failed", "canceled", "skipped"].includes(transfer.status)) {
      progress.active.delete(transfer);
    }
  }

  forgetTransfer(transfer: TransferItem): void {
    this.updateTransferProgress(transfer);
    this.tracked.delete(transfer.id);
  }

  finishReport(report: OperationReport, options: { canceled?: boolean } = {}): void {
    finishOperationReport(report, this.state.operationContexts.has(report.id), options);
    this.moveReportToFront(report);
    this.state.operationControllers.delete(report.id);
    this.progress.delete(report.id);
    this.state.emit("terminal");
  }

  private moveReportToFront(report: OperationReport): void {
    const index = this.state.reports.indexOf(report);
    if (index > 0) {
      this.state.reports.splice(index, 1);
      this.state.reports.unshift(report);
    }
  }

  failReport(
    report: OperationReport,
    error: unknown,
    options: { countFailure?: boolean } = {},
  ): void {
    const normalized = failOperationReport(
      report,
      error,
      this.state.operationContexts.has(report.id),
      options,
    );
    warnBestEffort(this.state.logger, `Operation failed: ${report.kind}`, normalized);
    this.moveReportToFront(report);
    this.state.operationControllers.delete(report.id);
    this.progress.delete(report.id);
    this.state.emit("terminal");
  }
}

interface TransferProgress {
  done: number;
  total: number;
  unknown: number;
  active: Map<TransferItem, ByteProgress>;
}
