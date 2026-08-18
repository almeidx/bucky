import { beforeEach, describe, expect, it } from "vitest";
import {
  awsMock,
  createAdapter,
  previewCodecMock,
  resetS3AdapterTestHarnessMocks,
} from "./s3AdapterTestHarness.js";
import { mockPreviewObject } from "./s3AdapterPreviewTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter preview text", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("passes abort signals to preview metadata and body requests", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    mockPreviewObject("text/plain", Buffer.from("hello"));

    await adapter.preview(
      {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "hello.txt",
      },
      { abortSignal: controller.signal },
    );

    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[1]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[2]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("keeps malformed generic image-like bytes unsupported without decoding them as text", async () => {
    const adapter = await createAdapter();
    const weakGifPrefix = Buffer.alloc(10);
    weakGifPrefix.write("GIFxxx", 0, "ascii");
    weakGifPrefix.writeUInt16LE(32, 6);
    weakGifPrefix.writeUInt16LE(24, 8);
    mockPreviewObject("application/octet-stream", Buffer.from([0xff, 0xd8, 0x00, 0x01]));
    mockPreviewObject("application/octet-stream", weakGifPrefix);

    const malformedJpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "binary.bin",
    });
    const weakGif = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "binary-object",
    });

    expect(malformedJpeg).toEqual(
      expect.objectContaining({
        kind: "unsupported",
        contentType: "application/octet-stream",
        bytesFetched: 4,
        message: "Unsupported preview type. Download the object to inspect it.",
      }),
    );
    expect(weakGif).toEqual(
      expect.objectContaining({
        kind: "unsupported",
        contentType: "application/octet-stream",
        bytesFetched: 10,
        message: "Unsupported preview type. Download the object to inspect it.",
      }),
    );
    expect(previewCodecMock.decode).not.toHaveBeenCalled();
  });

  it("falls back when preview content type cannot be inferred", async () => {
    const adapter = await createAdapter();
    mockPreviewObject(undefined, Buffer.from("raw bytes"));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "binary-object",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "unsupported",
        contentType: undefined,
        bytesFetched: 9,
        message: "Unsupported preview type. Download the object to inspect it.",
      }),
    );
    expect(previewCodecMock.decode).not.toHaveBeenCalled();
  });

  it("infers textual preview content types when the provider omits them", async () => {
    const adapter = await createAdapter();
    mockPreviewObject(undefined, Buffer.from("plain text\n"));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "notes.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        contentType: "text/plain",
        bytesFetched: 11,
        text: "plain text\n",
      }),
    );
  });

  it("treats missing preview bodies as bounded empty content", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 0,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        ContentType: "text/plain",
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "empty.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        bytesFetched: 0,
        text: "",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledWith(Buffer.alloc(0), "utf8");
  });

  it("escapes unsafe preview text controls", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("text/plain", Buffer.from("safe\r\u001b[31m\u0000\nnext"));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "controls.log",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "log",
        text: "safe\\u000d\\u001b[31m\\u0000\nnext",
      }),
    );
  });
});
