import type { DiagnosticEntry, RendererConnectionMetadata } from "../../../../shared/types.js";

export interface DiagnosticsPanelModel {
  entries: DiagnosticEntryModel[];
  verboseLoggingStatus: string;
}

export interface DiagnosticEntryModel {
  accessibleName: string;
  at: string;
  details: DiagnosticDetailModel[];
  formattedAt: string;
  id: string;
  message: string;
  operation: string;
  operationLabel: string;
  raw?: string;
}

export interface DiagnosticDetailModel {
  label: string;
  value: string;
}

export function buildDiagnosticsPanelModel(
  diagnostics: readonly DiagnosticEntry[],
  verboseLogging: boolean,
  connections: readonly RendererConnectionMetadata[] = [],
): DiagnosticsPanelModel {
  return {
    entries: diagnostics.map((entry, index) => diagnosticEntryModel(entry, index, connections)),
    verboseLoggingStatus: verboseLogging
      ? "File logging includes debug details."
      : "File logging includes warnings only.",
  };
}

function diagnosticEntryModel(
  entry: DiagnosticEntry,
  index: number,
  connections: readonly RendererConnectionMetadata[],
): DiagnosticEntryModel {
  const operationLabel = formatOperationLabel(entry.operation);
  const formattedAt = formatDiagnosticTimestamp(entry.at);
  const model: DiagnosticEntryModel = {
    accessibleName: `${operationLabel} at ${formattedAt}, entry ${index + 1}`,
    at: entry.at,
    details: diagnosticDetails(entry, connections),
    formattedAt,
    id: entry.id,
    message: entry.message,
    operation: entry.operation,
    operationLabel,
  };
  if (entry.raw) {
    model.raw = entry.raw;
  }
  return model;
}

function diagnosticDetails(
  entry: DiagnosticEntry,
  connections: readonly RendererConnectionMetadata[],
): DiagnosticDetailModel[] {
  const details: DiagnosticDetailModel[] = [];
  const connection = entry.connectionId
    ? connections.find((candidate) => candidate.id === entry.connectionId)
    : undefined;
  if (connection) {
    details.push({ label: "Connection", value: connection.displayName });
  }
  if (entry.bucket) {
    details.push({ label: "Bucket", value: entry.bucket });
  }
  if (entry.endpoint) {
    details.push({ label: "Endpoint", value: entry.endpoint });
  }
  if (entry.region) {
    details.push({ label: "Region", value: entry.region });
  }
  if (entry.httpStatus !== undefined) {
    details.push({ label: "HTTP status", value: String(entry.httpStatus) });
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

function formatOperationLabel(operation: string): string {
  const words = operation
    .replaceAll(/[-_]+/gu, " ")
    .replaceAll(/([a-z\d])([A-Z])/gu, "$1 $2")
    .trim()
    .toLocaleLowerCase();
  return words ? `${words[0]!.toLocaleUpperCase()}${words.slice(1)}` : "Diagnostic";
}

function formatDiagnosticTimestamp(at: string): string {
  const timestamp = new Date(at);
  if (Number.isNaN(timestamp.getTime())) {
    return at;
  }
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    fractionalSecondDigits: 3,
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    second: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
    year: "numeric",
  }).format(timestamp);
}
