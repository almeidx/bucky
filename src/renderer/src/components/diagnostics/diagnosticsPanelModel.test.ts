import { describe, expect, it } from "vitest";
import type { ConnectionId, DiagnosticEntry } from "../../../../shared/types.js";
import { buildDiagnosticsPanelModel } from "./diagnosticsPanelModel.js";

const connectionId = "connection-1" as ConnectionId;

describe("diagnosticsPanelModel", () => {
  it("maps verbose logging state into status text", () => {
    expect(buildDiagnosticsPanelModel([], true).verboseLoggingStatus).toBe(
      "Debug log lines are enabled.",
    );
    expect(buildDiagnosticsPanelModel([], false).verboseLoggingStatus).toBe(
      "Only warnings are written.",
    );
  });

  it("builds ordered transport detail rows for complete diagnostic entries", () => {
    expect(buildDiagnosticsPanelModel([diagnosticEntry()], false).entries).toEqual([
      {
        details: [
          { label: "Endpoint", value: "https://s3.amazonaws.com" },
          { label: "Region", value: "us-east-1" },
          { label: "Status", value: "403" },
          { label: "Request ID", value: "REQ123" },
          { label: "Duration", value: "184 ms" },
          { label: "Retries", value: "2" },
        ],
        id: "diag_1",
        message: "The provider denied list prefix.",
        operation: "list-prefix",
        raw: '{"Authorization":"[REDACTED]"}',
      },
    ]);
  });

  it("omits absent optional diagnostic details and raw payloads", () => {
    expect(
      buildDiagnosticsPanelModel(
        [
          diagnosticEntry({
            durationMs: undefined,
            endpoint: undefined,
            httpStatus: undefined,
            providerRequestId: undefined,
            raw: undefined,
            region: undefined,
            retryCount: undefined,
          }),
        ],
        false,
      ).entries,
    ).toEqual([
      {
        details: [],
        id: "diag_1",
        message: "The provider denied list prefix.",
        operation: "list-prefix",
      },
    ]);
  });

  it("keeps zero-valued diagnostic detail rows", () => {
    expect(
      buildDiagnosticsPanelModel(
        [
          diagnosticEntry({
            durationMs: 0,
            httpStatus: 0,
            retryCount: 0,
          }),
        ],
        false,
      ).entries[0]?.details,
    ).toEqual([
      { label: "Endpoint", value: "https://s3.amazonaws.com" },
      { label: "Region", value: "us-east-1" },
      { label: "Status", value: "0" },
      { label: "Request ID", value: "REQ123" },
      { label: "Duration", value: "0 ms" },
      { label: "Retries", value: "0" },
    ]);
  });
});

function diagnosticEntry(patch: Partial<DiagnosticEntry> = {}): DiagnosticEntry {
  return {
    at: "2026-06-21T00:00:00.000Z",
    bucket: "example-backups",
    connectionId,
    durationMs: 184,
    endpoint: "https://s3.amazonaws.com",
    httpStatus: 403,
    id: "diag_1",
    message: "The provider denied list prefix.",
    operation: "list-prefix",
    providerRequestId: "REQ123",
    raw: '{"Authorization":"[REDACTED]"}',
    region: "us-east-1",
    retryCount: 2,
    ...patch,
  };
}
