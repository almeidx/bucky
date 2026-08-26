import { describe, expect, it } from "vitest";
import type {
  ConnectionId,
  DiagnosticEntry,
  RendererConnectionMetadata,
} from "../../../../shared/types.js";
import { buildDiagnosticsPanelModel } from "./diagnosticsPanelModel.js";

const connectionId = "connection-1" as ConnectionId;

describe("diagnosticsPanelModel", () => {
  it("maps verbose logging state into status text", () => {
    expect(buildDiagnosticsPanelModel([], true).verboseLoggingStatus).toBe(
      "File logging includes debug details.",
    );
    expect(buildDiagnosticsPanelModel([], false).verboseLoggingStatus).toBe(
      "File logging includes warnings only.",
    );
  });

  it("builds ordered transport detail rows for complete diagnostic entries", () => {
    const entry = buildDiagnosticsPanelModel([diagnosticEntry()], false, [
      {
        id: connectionId,
        displayName: "Production archive",
      } as RendererConnectionMetadata,
    ]).entries[0];

    expect(entry).toMatchObject({
      accessibleName: expect.stringMatching(/^List prefix at .+2026.+UTC, entry 1$/u),
      at: "2026-06-21T00:00:00.000Z",
      details: [
        { label: "Connection", value: "Production archive" },
        { label: "Bucket", value: "example-backups" },
        { label: "Endpoint", value: "https://s3.amazonaws.com" },
        { label: "Region", value: "us-east-1" },
        { label: "HTTP status", value: "403" },
        { label: "Request ID", value: "REQ123" },
        { label: "Duration", value: "184 ms" },
        { label: "Retries", value: "2" },
      ],
      formattedAt: expect.stringMatching(/2026.+UTC/u),
      id: "diag_1",
      message: "The provider denied list prefix.",
      operation: "list-prefix",
      operationLabel: "List prefix",
      raw: '{"Authorization":"[REDACTED]"}',
    });
  });

  it("omits absent optional diagnostic details and raw payloads", () => {
    expect(
      buildDiagnosticsPanelModel(
        [
          diagnosticEntry({
            durationMs: undefined,
            bucket: undefined,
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
        accessibleName: expect.stringMatching(/^List prefix at .+, entry 1$/u),
        at: "2026-06-21T00:00:00.000Z",
        details: [],
        formattedAt: expect.stringMatching(/2026.+UTC/u),
        id: "diag_1",
        message: "The provider denied list prefix.",
        operation: "list-prefix",
        operationLabel: "List prefix",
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
      { label: "Bucket", value: "example-backups" },
      { label: "Endpoint", value: "https://s3.amazonaws.com" },
      { label: "Region", value: "us-east-1" },
      { label: "HTTP status", value: "0" },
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
