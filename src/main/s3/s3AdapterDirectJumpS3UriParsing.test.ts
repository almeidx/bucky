import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter direct jump S3 URI parsing", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("preserves literal spaces in s3 URI direct-jump keys", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: "folder/ report.txt ", Size: 12 }],
        IsTruncated: false,
      });

    const result = await adapter.directJump(
      "conn" as ConnectionId,
      "bucket",
      "s3://archive/folder/ report.txt ",
    );

    expect(awsMock.clientConfigs[0]).toEqual(expect.objectContaining({ region: "us-east-1" }));
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "archive", Key: "folder/ report.txt " }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "archive", Prefix: "folder/" }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "archive",
        prefix: "folder/",
        selectedKey: "folder/ report.txt ",
        treatedAs: "object",
      }),
    );
  });

  it("decodes percent-encoded s3 URI direct-jump bucket segments without decoding keys", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: "folder/report%2Dfinal.txt", Size: 12 }],
        IsTruncated: false,
      });

    const result = await adapter.directJump(
      "conn" as ConnectionId,
      "bucket",
      "s3://reports%2Darchive/folder/report%2Dfinal.txt",
    );

    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "reports-archive",
        Key: "folder/report%2Dfinal.txt",
      }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "reports-archive",
        prefix: "folder/",
        selectedKey: "folder/report%2Dfinal.txt",
        treatedAs: "object",
      }),
    );
  });

  it("recognizes direct-jump S3 URI schemes case-insensitively", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: "folder/report.txt", Size: 12 }],
        IsTruncated: false,
      });

    const result = await adapter.directJump(
      "conn" as ConnectionId,
      "bucket",
      "S3://archive/folder/report.txt",
    );

    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "archive", Key: "folder/report.txt" }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "archive",
        prefix: "folder/",
        selectedKey: "folder/report.txt",
        treatedAs: "object",
      }),
    );
  });

  it("keeps malformed percent-escaped s3 URI bucket segments literal", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [],
      Contents: [],
      IsTruncated: false,
    });

    const result = await adapter.directJump("conn" as ConnectionId, "bucket", "s3://bad%ZZ/");

    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "bad%ZZ", Prefix: "" }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bad%ZZ",
        prefix: "",
        treatedAs: "prefix",
      }),
    );
  });
});
