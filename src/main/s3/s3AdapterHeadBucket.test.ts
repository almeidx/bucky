import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter head bucket", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("uses remembered bucket regions for explicit head bucket validation", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          manual: "eu-west-1",
        },
      },
    );
    awsMock.send.mockResolvedValueOnce({});

    await adapter.headBucket("conn" as ConnectionId, "manual");

    expect(awsMock.clientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
    expect(awsMock.sendClientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "manual" });
  });

  it("normalizes explicit head bucket identity before provider reads", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          manual: "eu-west-1",
        },
      },
    );
    awsMock.send.mockResolvedValueOnce({});

    await adapter.headBucket(" conn " as ConnectionId, " manual ");

    expect(awsMock.clientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("HeadBucketCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "manual" });
  });

  it("rejects malformed explicit head bucket identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.headBucket(" " as ConnectionId, "manual")).rejects.toThrow(
      "Connection id must not be empty.",
    );
    await expect(
      adapter.headBucket("conn" as ConnectionId, {} as unknown as string),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(adapter.headBucket("conn" as ConnectionId, " ")).rejects.toThrow(
      "Bucket must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
