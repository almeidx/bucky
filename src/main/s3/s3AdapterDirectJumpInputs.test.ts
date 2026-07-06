import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter direct jump inputs", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("normalizes direct-jump connection and bucket identity while preserving literal keys", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: " report.txt ", Size: 12 }],
        IsTruncated: false,
      });

    const result = await adapter.directJump(" conn " as ConnectionId, " bucket ", " report.txt ");

    expect(adapter.configStoreMock.findConnection).toHaveBeenCalledWith("conn");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "bucket", Key: " report.txt " }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "bucket", Prefix: "" }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        selectedKey: " report.txt ",
        treatedAs: "object",
      }),
    );
  });

  it("rejects malformed direct-jump identity before provider calls", async () => {
    const adapter = await createAdapter();

    await expect(adapter.directJump(" " as ConnectionId, "bucket", "report.txt")).rejects.toThrow(
      "Connection id must not be empty.",
    );
    await expect(
      adapter.directJump("conn" as ConnectionId, [] as unknown as string, "report.txt"),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.directJump("conn" as ConnectionId, "bucket", 123 as unknown as string),
    ).rejects.toThrow("Path must be a string.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
