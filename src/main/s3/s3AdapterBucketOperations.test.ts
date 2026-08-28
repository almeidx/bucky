import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

const regionAwareConnection = {
  region: "us-east-1",
  bucketRegions: { manual: "eu-west-1", archive: "eu-west-1" },
};

describe("S3Adapter bucket operations", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  describe("listBuckets", () => {
    it("uses remembered bucket regions for manually pinned bucket validation", async () => {
      const adapter = await createAdapter(
        {},
        { ...regionAwareConnection, pinnedBuckets: ["manual"] },
      );
      awsMock.send.mockResolvedValueOnce({ Buckets: [] }).mockResolvedValueOnce({});

      const result = await adapter.listBuckets("conn" as ConnectionId);

      expect(result).toEqual([
        {
          name: "manual",
          status: "verified",
          manuallyPinned: true,
        },
      ]);
      expect(awsMock.clientConfigs).toEqual([
        expect.objectContaining({ region: "us-east-1" }),
        expect.objectContaining({ region: "eu-west-1" }),
      ]);
      expect(awsMock.sendClientConfigs).toEqual([
        expect.objectContaining({ region: "us-east-1" }),
        expect.objectContaining({ region: "eu-west-1" }),
      ]);
    });

    it("does not fall back to pinned buckets when bucket discovery fails from signature errors", async () => {
      const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
      awsMock.send.mockRejectedValueOnce({
        name: "SignatureDoesNotMatch",
        message: "The request signature did not match.",
        $metadata: { httpStatusCode: 403, requestId: "REQ-SIG" },
      });

      await expect(adapter.listBuckets("conn" as ConnectionId)).rejects.toEqual(
        expect.objectContaining({
          name: "SignatureDoesNotMatch",
          message: "The request signature did not match.",
        }),
      );

      expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
        "ListBucketsCommand",
      ]);
    });

    it("normalizes bucket list connection ids before provider reads", async () => {
      const adapter = await createAdapter({}, { pinnedBuckets: [] });
      awsMock.send.mockResolvedValueOnce({ Buckets: [{ Name: "visible" }] });

      const result = await adapter.listBuckets(" conn " as ConnectionId);

      expect(result).toEqual([
        {
          name: "visible",
          status: "unverified",
          creationDate: undefined,
          manuallyPinned: false,
        },
      ]);
      expect(adapter.configStoreMock.findConnection).toHaveBeenCalledWith("conn");
      expect(adapter.secretStoreMock.loadSecret).toHaveBeenCalledWith(
        expect.objectContaining({ id: "conn" }),
      );
      expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("ListBucketsCommand");
    });
  });

  describe("headBucket", () => {
    it("normalizes identity and uses remembered bucket regions", async () => {
      const adapter = await createAdapter({}, regionAwareConnection);
      awsMock.send.mockResolvedValueOnce({});

      await adapter.headBucket(" conn " as ConnectionId, " manual ");

      expect(awsMock.clientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
      expect(awsMock.sendClientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
      expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("HeadBucketCommand");
      expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "manual" });
    });
  });

  describe("deleteBucket", () => {
    it("deletes buckets through the provider with normalized identity", async () => {
      const adapter = await createAdapter({}, regionAwareConnection);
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
  });

  it.each([
    {
      label: "head bucket blank connection id",
      invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) =>
        adapter.headBucket(" " as ConnectionId, "manual"),
      message: "Connection id must not be empty.",
    },
    {
      label: "head bucket non-string bucket",
      invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) =>
        adapter.headBucket("conn" as ConnectionId, {} as unknown as string),
      message: "Bucket must be a string.",
    },
    {
      label: "head bucket blank bucket",
      invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) =>
        adapter.headBucket("conn" as ConnectionId, " "),
      message: "Bucket must not be empty.",
    },
    {
      label: "delete bucket blank connection id",
      invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) =>
        adapter.deleteBucket(" " as ConnectionId, "archive"),
      message: "Connection id must not be empty.",
    },
    {
      label: "delete bucket non-string bucket",
      invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) =>
        adapter.deleteBucket("conn" as ConnectionId, {} as unknown as string),
      message: "Bucket must be a string.",
    },
    {
      label: "delete bucket blank bucket",
      invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) =>
        adapter.deleteBucket("conn" as ConnectionId, " "),
      message: "Bucket must not be empty.",
    },
  ])("rejects malformed $label before provider access", async ({ invoke, message }) => {
    const adapter = await createAdapter();

    await expect(invoke(adapter)).rejects.toThrow(message);

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
