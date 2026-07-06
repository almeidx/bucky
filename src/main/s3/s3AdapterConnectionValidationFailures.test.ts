import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter connection validation failures", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("records malformed validation ids without touching stores or provider clients", async () => {
    const adapter = await createAdapter();

    const result = await adapter.testConnection(" " as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        message: "Connection id must not be empty.",
        error: expect.objectContaining({ category: "unknown" }),
      }),
    );
    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "test-connection",
        message: "Connection id must not be empty.",
      }),
    );
  });

  it("fails Test Connection when bucket discovery reports a signature error", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"], status: "verified" });
    awsMock.send.mockRejectedValueOnce({
      name: "SignatureDoesNotMatch",
      message: "The request signature did not match.",
      $metadata: { httpStatusCode: 403, requestId: "REQ-SIG" },
    });

    const result = await adapter.testConnection("conn" as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        error: expect.objectContaining({
          category: "signature",
          providerRequestId: "REQ-SIG",
        }),
      }),
    );
    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        lastValidation: expect.objectContaining({
          ok: false,
          error: expect.objectContaining({ category: "signature" }),
        }),
      }),
    );
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListBucketsCommand",
    ]);
  });

  it("records failed validation when stored credentials are unavailable", async () => {
    const adapter = await createAdapter({}, { status: "verified" }, async () => {
      throw new Error("No stored credentials for this connection.");
    });

    const result = await adapter.testConnection("conn" as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        message: "No stored credentials are available for this connection.",
        error: expect.objectContaining({
          category: "credentials-unavailable",
          hint: expect.stringContaining("Re-enter"),
        }),
      }),
    );
    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        lastValidation: expect.objectContaining({
          ok: false,
          error: expect.objectContaining({ category: "credentials-unavailable" }),
        }),
      }),
    );
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "test-connection",
        message: "No stored credentials are available for this connection.",
        raw: expect.stringContaining("No stored credentials"),
      }),
    );
  });

  it("reports missing validation connections without persisting stale status", async () => {
    const adapter = await createAdapter();
    adapter.configStoreMock.findConnection.mockReturnValue(
      undefined as unknown as ConnectionMetadata,
    );

    const result = await adapter.testConnection("missing" as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        message: "Connection not found.",
        error: expect.objectContaining({ category: "unknown" }),
      }),
    );
    expect(adapter.configStoreMock.patchConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: "missing",
        operation: "test-connection",
        endpoint: undefined,
        region: undefined,
        message: "Connection not found.",
      }),
    );
  });
});
