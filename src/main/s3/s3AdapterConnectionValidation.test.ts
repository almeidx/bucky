import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter connection validation", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("marks an unverified connection verified after a successful prefix list", async () => {
    const adapter = await createAdapter({}, { status: "unverified" });
    awsMock.send.mockResolvedValueOnce({
      Contents: [{ Key: "manifest.json", Size: 10 }],
      IsTruncated: false,
    });

    await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "verified",
        lastValidation: expect.objectContaining({
          ok: true,
          message: "Successfully listed bucket/",
        }),
      }),
    );
  });

  it("does not rewrite already verified connections after a successful prefix list", async () => {
    const adapter = await createAdapter({}, { status: "verified" });
    awsMock.send.mockResolvedValueOnce({
      Contents: [{ Key: "manifest.json", Size: 10 }],
      IsTruncated: false,
    });

    await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect(adapter.configStoreMock.patchConnection).not.toHaveBeenCalled();
  });

  it("validates connections and pinned buckets", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send
      .mockResolvedValueOnce({ Buckets: [{ Name: "visible" }] })
      .mockResolvedValueOnce({});

    const result = await adapter.testConnection("conn" as ConnectionId);

    expect(result.ok).toBe(true);
    expect(result.buckets?.map((bucket) => bucket.name)).toEqual(["visible", "manual"]);
  });

  it("normalizes validation connection ids before provider reads and diagnostics", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: [] });
    awsMock.send.mockResolvedValueOnce({ Buckets: [] });

    const result = await adapter.testConnection(" conn " as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: true,
        message: "Connected. 0 bucket(s) visible or pinned.",
      }),
    );
    expect(adapter.configStoreMock.findConnection).toHaveBeenCalledWith("conn");
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: "conn",
        operation: "test-connection",
      }),
    );
  });

  it("keeps Test Connection pinned buckets verified through minimal-list fallback", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send
      .mockResolvedValueOnce({ Buckets: [] })
      .mockRejectedValueOnce({ name: "AccessDenied", message: "HeadBucket denied" })
      .mockResolvedValueOnce({ Contents: [], IsTruncated: false });

    const result = await adapter.testConnection("conn" as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: true,
        buckets: [
          {
            name: "manual",
            status: "verified",
            manuallyPinned: true,
          },
        ],
      }),
    );
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListBucketsCommand",
      "HeadBucketCommand",
      "ListObjectsV2Command",
    ]);
    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        lastValidation: expect.objectContaining({
          ok: true,
          buckets: [
            expect.objectContaining({
              name: "manual",
              status: "verified",
            }),
          ],
        }),
      }),
    );
  });
});
