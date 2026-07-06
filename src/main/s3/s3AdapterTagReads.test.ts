import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter tag reads", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("normalizes tag read identity before provider reads", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      TagSet: [
        { Key: "env", Value: "prod" },
        { Key: "empty", Value: "" },
      ],
    });

    const result = await adapter.getTags(" conn " as ConnectionId, " bucket ", " key ");

    expect(result).toEqual({ empty: "", env: "prod" });
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetObjectTaggingCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " key ",
      }),
    );
  });

  it("treats omitted provider tag sets as empty", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({});

    const result = await adapter.getTags("conn" as ConnectionId, "bucket", "key");

    expect(result).toEqual({});
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetObjectTaggingCommand");
  });

  it("ignores malformed provider tag set shapes", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ TagSet: { Key: "env", Value: "prod" } })
      .mockResolvedValueOnce({
        TagSet: [
          null,
          "bad",
          { Key: " env ", Value: "prod" },
          { Key: "empty" },
          { Key: " ", Value: "ignored" },
          { Key: "bad-value", Value: 123 },
        ],
      });

    const nonArray = await adapter.getTags("conn" as ConnectionId, "bucket", "key");
    const mixed = await adapter.getTags("conn" as ConnectionId, "bucket", "key");

    expect(nonArray).toEqual({});
    expect(mixed).toEqual({ " env ": "prod", empty: "" });
  });

  it("rejects malformed tag read identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.getTags(" " as ConnectionId, "bucket", "key")).rejects.toThrow(
      "Connection id must not be empty.",
    );
    await expect(
      adapter.getTags("conn" as ConnectionId, null as unknown as string, "key"),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(adapter.getTags("conn" as ConnectionId, "bucket", "")).rejects.toThrow(
      "Object key must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
