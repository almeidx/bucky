import type { ConnectionId, OperationDetail, OperationReport } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";

export interface SingleObjectOperationHost {
  operationSignal(report: OperationReport): AbortSignal;
  markReportRunning(report: OperationReport): void;
  runLimited<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  addReportDetail(report: OperationReport, detail: OperationDetail): void;
  finishReport(report: OperationReport, options?: { canceled?: boolean }): void;
  failReport(report: OperationReport, error: unknown, options?: { countFailure?: boolean }): void;
}

export async function runSingleObjectOperation(
  host: SingleObjectOperationHost,
  input: {
    report: OperationReport;
    connectionId: ConnectionId;
    key: string;
    run(signal: AbortSignal): Promise<string>;
  },
): Promise<void> {
  const signal = host.operationSignal(input.report);
  try {
    host.markReportRunning(input.report);
    if (signal.aborted) {
      addCanceledDetail(host, input.report, input.key, "Canceled before operation started.");
      host.finishReport(input.report, { canceled: true });
      return;
    }
    const message = await host.runLimited(input.connectionId, async () => {
      if (signal.aborted) {
        return undefined;
      }
      return input.run(signal);
    });
    if (message === undefined) {
      addCanceledDetail(host, input.report, input.key, "Canceled before operation started.");
      host.finishReport(input.report, { canceled: true });
      return;
    }
    host.addReportDetail(input.report, {
      key: input.key,
      status: "succeeded",
      message,
    });
    host.finishReport(input.report);
  } catch (error) {
    if (signal.aborted) {
      addCanceledDetail(host, input.report, input.key, "Canceled before operation finished.");
      host.finishReport(input.report, { canceled: true });
    } else {
      const normalized = normalizeError(error, input.report.kind);
      host.addReportDetail(input.report, {
        key: input.key,
        status: "failed",
        message: normalized.message,
        error: normalized,
      });
      host.failReport(input.report, normalized, { countFailure: false });
    }
  }
}

function addCanceledDetail(
  host: SingleObjectOperationHost,
  report: OperationReport,
  key: string,
  message: string,
): void {
  host.addReportDetail(report, {
    key,
    status: "canceled",
    message,
  });
}
