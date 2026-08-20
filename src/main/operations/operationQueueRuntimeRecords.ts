import type {
  ConnectionId,
  OperationDetail,
  OperationId,
  OperationReport,
  TransferItem,
} from "../../shared/types.js";
import { warnBestEffort, type Logger } from "../logging/logger.js";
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
  transferByteProgress,
} from "./operationQueueTransferState.js";

export interface OperationQueueRuntimeRecordsState {
  transfers: TransferItem[];
  reports: OperationReport[];
  operationControllers: Map<OperationId, AbortController>;
  operationContexts: Map<OperationId, OperationRetryContext>;
  logger: Logger;
  emit(): void;
}

export class OperationQueueRuntimeRecords {
  constructor(private readonly state: OperationQueueRuntimeRecordsState) {}

  createReport(kind: OperationReport["kind"], summary: string): OperationReport {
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
    this.state.emit();
    return transfer;
  }

  addReportDetail(report: OperationReport, detail: OperationDetail): void {
    addOperationReportDetail(report, detail, this.state.operationContexts.has(report.id));
    this.state.emit();
  }

  updateReportSummary(report: OperationReport, summary: string): void {
    if (updateOperationReportSummary(report, summary)) {
      this.state.emit();
    }
  }

  transferByteProgress(operationId: OperationId, kind: TransferItem["kind"]): ByteProgress {
    return transferByteProgress(this.state.transfers, operationId, kind);
  }

  finishReport(report: OperationReport, options: { canceled?: boolean } = {}): void {
    finishOperationReport(report, this.state.operationContexts.has(report.id), options);
    this.state.operationControllers.delete(report.id);
    this.state.emit();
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
    this.state.operationControllers.delete(report.id);
    this.state.emit();
  }
}
