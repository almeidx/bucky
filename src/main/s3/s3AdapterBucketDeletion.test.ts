import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter bucket deletion", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("deletes buckets through the provider with normalized identity", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          archive: "eu-west-1",
        },
      },
    );
    awsMock.send.mockResolvedValueOnce({});

    await adapter.deleteBucket(" conn " as ConnectionId, " archive ");

    expect(awsMock.clientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("DeleteBucketCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "archive" });
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: "conn",
        bucket: "archive",
        operation: "delete-bucket",
        message: "Deleted bucket archive.",
      }),
    );
  });

  it("records provider diagnostics when bucket deletion fails", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockRejectedValueOnce({
      name: "AccessDenied",
      message: "denied",
      $metadata: {
        httpStatusCode: 403,
        requestId: "REQ-DELETE",
        attempts: 2,
      },
    });

    await expect(adapter.deleteBucket("conn" as ConnectionId, "archive")).rejects.toEqual(
      expect.objectContaining({
        category: "access-denied",
        httpStatus: 403,
        providerRequestId: "REQ-DELETE",
        retryCount: 1,
      }),
    );

    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: "conn",
        bucket: "archive",
        operation: "delete-bucket",
        endpoint: "http://127.0.0.1:9000",
        region: "us-east-1",
        httpStatus: 403,
        providerRequestId: "REQ-DELETE",
        retryCount: 1,
        raw: expect.stringContaining("AccessDenied"),
      }),
    );
  });

  it("rejects malformed delete bucket identity before provider writes", async () => {
    const adapter = await createAdapter();

    await expect(adapter.deleteBucket(" " as ConnectionId, "archive")).rejects.toThrow(
      "Connection id must not be empty.",
    );
    await expect(
      adapter.deleteBucket("conn" as ConnectionId, {} as unknown as string),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(adapter.deleteBucket("conn" as ConnectionId, " ")).rejects.toThrow(
      "Bucket must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
