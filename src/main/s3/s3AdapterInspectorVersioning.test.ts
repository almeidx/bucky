import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter inspector versioning", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("shows inspector versioning warnings for suspended bucket versioning", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({ Status: "Suspended" });

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(result.versioningWarning).toContain("delete markers");
  });

  it("keeps inspector details usable when bucket versioning cannot be read", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockRejectedValueOnce({
        name: "AccessDenied",
        message: "Versioning read denied",
      });

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        key: "manifest.json",
        versioningWarning: undefined,
      }),
    );
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetBucketVersioningCommand",
    ]);
  });

  it("keeps inspector details usable when bucket versioning status is malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({ Status: 123 });

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(result.versioningWarning).toBeUndefined();
  });

  it("normalizes bucket versioning identity before provider reads", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send.mockResolvedValueOnce({ Status: "Enabled" });

    const status = await adapter.bucketVersioning(" conn " as ConnectionId, " bucket ", {
      abortSignal: controller.signal,
    });

    expect(status).toBe("Enabled");
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetBucketVersioningCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "bucket" });
    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("normalizes malformed bucket versioning status to unknown", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({ Status: { malformed: true } });

    const status = await adapter.bucketVersioning("conn" as ConnectionId, "bucket");

    expect(status).toBeUndefined();
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetBucketVersioningCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "bucket" });
  });

  it("rejects malformed bucket versioning identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.bucketVersioning(" " as ConnectionId, "bucket")).rejects.toThrow(
      "Connection id must not be empty.",
    );
    await expect(
      adapter.bucketVersioning("conn" as ConnectionId, [] as unknown as string),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(adapter.bucketVersioning("conn" as ConnectionId, " ")).rejects.toThrow(
      "Bucket must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
