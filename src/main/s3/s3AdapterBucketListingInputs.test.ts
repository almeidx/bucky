import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter bucket listing inputs", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("normalizes bucket list connection ids before provider reads", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: [] });
    awsMock.send.mockResolvedValueOnce({ Buckets: [{ Name: "visible" }] });

    const result = await adapter.listBuckets(" conn " as ConnectionId);

    expect(result).toEqual([
      {
        name: "visible",
        status: "verified",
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

  it("rejects malformed bucket list connection ids before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.listBuckets(" " as ConnectionId)).rejects.toThrow(
      "Connection id must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
