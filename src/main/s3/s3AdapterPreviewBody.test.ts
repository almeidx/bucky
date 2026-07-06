import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import { DEFAULT_PREVIEW_BYTE_LIMIT } from "../../shared/constants.js";
import type { ConnectionId, PreviewRequest } from "../../shared/types.js";

describe("S3Adapter preview body", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("previews text content and refuses oversized objects", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 5,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
        ContentType: "text/plain",
      });

    const text = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "hello.txt",
    });

    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 10_000_000,
        ContentType: "application/octet-stream",
        Metadata: {},
      })
      .mockResolvedValueOnce({});

    const tooLarge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "large.bin",
    });

    expect(text).toEqual(expect.objectContaining({ kind: "text", text: "hello" }));
    expect(tooLarge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        bytesFetched: 0,
        contentType: "application/octet-stream",
      }),
    );
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetBucketVersioningCommand",
      "GetObjectCommand",
      "HeadObjectCommand",
      "GetBucketVersioningCommand",
    ]);
  });

  it("normalizes preview object identity before provider reads", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 5,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
        ContentType: "text/plain",
      });

    const preview = await adapter.preview({
      connectionId: " conn " as ConnectionId,
      bucket: " bucket ",
      key: " hello.txt ",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        title: " hello.txt ",
        text: "hello",
      }),
    );
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " hello.txt ",
        ChecksumMode: "ENABLED",
      }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " hello.txt ",
        Range: `bytes=0-${DEFAULT_PREVIEW_BYTE_LIMIT - 1}`,
      }),
    );
  });

  it("rejects malformed preview object identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.preview(null as unknown as PreviewRequest)).rejects.toThrow(
      "Preview request must be an object.",
    );
    await expect(
      adapter.preview({
        connectionId: " ",
        bucket: "bucket",
        key: "hello.txt",
      } as PreviewRequest),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.preview({
        connectionId: "conn" as ConnectionId,
        bucket: ["bucket"],
        key: "hello.txt",
      } as unknown as PreviewRequest),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.preview({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "",
      }),
    ).rejects.toThrow("Object key must not be empty.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
