import type { DiagnosticEntry } from "../../../../shared/types.js";

export interface DiagnosticsPanelModel {
  entries: DiagnosticEntryModel[];
  verboseLoggingStatus: string;
}

export interface DiagnosticEntryModel {
  details: DiagnosticDetailModel[];
  id: string;
  message: string;
  operation: string;
  raw?: string;
}

export interface DiagnosticDetailModel {
  label: string;
  value: string;
}

export function buildDiagnosticsPanelModel(
  diagnostics: readonly DiagnosticEntry[],
  verboseLogging: boolean,
): DiagnosticsPanelModel {
  return {
    entries: diagnostics.map(diagnosticEntryModel),
    verboseLoggingStatus: verboseLogging
      ? "Debug log lines are enabled."
      : "Only warnings are written.",
  };
}

function diagnosticEntryModel(entry: DiagnosticEntry): DiagnosticEntryModel {
  const model: DiagnosticEntryModel = {
    details: diagnosticDetails(entry),
    id: entry.id,
    message: entry.message,
    operation: entry.operation,
  };
  if (entry.raw) {
    model.raw = entry.raw;
  }
  return model;
}

function diagnosticDetails(entry: DiagnosticEntry): DiagnosticDetailModel[] {
  const details: DiagnosticDetailModel[] = [];
  if (entry.endpoint) {
    details.push({ label: "Endpoint", value: entry.endpoint });
  }
  if (entry.region) {
    details.push({ label: "Region", value: entry.region });
  }
  if (entry.httpStatus !== undefined) {
    details.push({ label: "Status", value: String(entry.httpStatus) });
  }
  if (entry.providerRequestId) {
    details.push({ label: "Request ID", value: entry.providerRequestId });
  }
  if (entry.durationMs !== undefined) {
    details.push({ label: "Duration", value: `${entry.durationMs} ms` });
  }
  if (entry.retryCount !== undefined) {
    details.push({ label: "Retries", value: String(entry.retryCount) });
  }
  return details;
}
