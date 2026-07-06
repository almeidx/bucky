import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter inspector tags", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("loads object tags into inspector details when requested", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        TagSet: [
          { Key: "env", Value: "prod" },
          { Key: "empty", Value: "" },
          { Key: "flag" },
          { Value: "ignored" },
          { Key: " \t ", Value: "ignored" },
          { Key: "team", Value: "platform" },
          { Key: 123 as unknown as string, Value: "ignored" },
          { Key: "bad-value", Value: 123 as unknown as string },
        ],
      });

    const result = await adapter.headObject(
      "conn" as ConnectionId,
      "bucket",
      "manifest.json",
      true,
    );

    expect(result.tags).toEqual({ empty: "", env: "prod", flag: "", team: "platform" });
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetBucketVersioningCommand",
      "GetObjectTaggingCommand",
    ]);
  });

  it("passes abort signals through inspector head, versioning, and tag reads", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({ Status: "Enabled" })
      .mockResolvedValueOnce({
        TagSet: [{ Key: "env", Value: "prod" }],
      });

    const result = await adapter.headObject(
      "conn" as ConnectionId,
      "bucket",
      "manifest.json",
      true,
      { abortSignal: controller.signal },
    );

    expect(result.tags).toEqual({ env: "prod" });
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetBucketVersioningCommand",
      "GetObjectTaggingCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[1]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[2]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("keeps inspector details usable when tag loading fails", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce({ name: "AccessDenied", message: "Tag read denied" });

    const result = await adapter.headObject(
      "conn" as ConnectionId,
      "bucket",
      "manifest.json",
      true,
    );

    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        key: "manifest.json",
        tags: undefined,
      }),
    );
  });
});
