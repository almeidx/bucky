/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter remembered bucket regions", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("uses the remembered destination bucket region for cross-bucket copy requests", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          source: "us-west-2",
          dest: "eu-central-1",
        },
      },
    );
    awsMock.send.mockResolvedValue({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "source",
      sourceKey: "object.txt",
      destinationBucket: "dest",
      destinationKey: "object.txt",
    });

    expect(awsMock.clientConfigs).toHaveLength(1);
    expect(awsMock.clientConfigs[0]).toEqual(expect.objectContaining({ region: "eu-central-1" }));
    expect(awsMock.sendClientConfigs[0]).toEqual(
      expect.objectContaining({ region: "eu-central-1" }),
    );
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: "object.txt",
        CopySource: "source/object.txt",
      }),
    );
  });

  it("persists remembered bucket regions without changing the base connection region", async () => {
    const adapter = await createAdapter({}, { region: "us-east-1" });

    await adapter.rememberBucketRegion("conn" as ConnectionId, "bucket", "eu-west-1");

    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        region: "us-east-1",
        bucketRegions: {
          bucket: "eu-west-1",
        },
      }),
    );
  });

  it("normalizes remembered bucket regions before persistence", async () => {
    const adapter = await createAdapter({}, { region: "us-east-1" });

    await adapter.rememberBucketRegion(" conn " as ConnectionId, " bucket ", " eu-west-1 ");

    expect(adapter.configStoreMock.findConnection).toHaveBeenCalledWith("conn");
    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        region: "us-east-1",
        bucketRegions: {
          bucket: "eu-west-1",
        },
      }),
    );
  });

  it("rejects malformed remembered bucket regions before persistence", async () => {
    const adapter = await createAdapter({}, { region: "us-east-1" });

    await expect(
      adapter.rememberBucketRegion(" " as ConnectionId, "bucket", "eu-west-1"),
    ).rejects.toThrow("Connection id must not be empty");
    await expect(
      adapter.rememberBucketRegion("conn" as ConnectionId, "", "eu-west-1"),
    ).rejects.toThrow("Bucket must not be empty");
    await expect(
      adapter.rememberBucketRegion("conn" as ConnectionId, "bucket", " "),
    ).rejects.toThrow("Region must not be empty");
    await expect(
      adapter.rememberBucketRegion("conn" as ConnectionId, {} as string, "eu-west-1"),
    ).rejects.toThrow("Bucket must be a string");

    expect(adapter.configStoreMock.patchConnection).not.toHaveBeenCalled();
  });

  it("rejects remembered bucket regions when the connection is missing", async () => {
    const adapter = await createAdapter({}, { region: "us-east-1" });
    adapter.configStoreMock.findConnection.mockReturnValue(
      undefined as unknown as ConnectionMetadata,
    );

    await expect(
      adapter.rememberBucketRegion("missing" as ConnectionId, "bucket", "eu-west-1"),
    ).rejects.toThrow("Connection not found.");

    expect(adapter.configStoreMock.patchConnection).not.toHaveBeenCalled();
  });
});
