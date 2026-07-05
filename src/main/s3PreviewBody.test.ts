import { Readable } from "node:stream";
import { ReadableStream } from "node:stream/web";
import { describe, expect, it, vi } from "vitest";
import {
  PreviewByteLimitError,
  previewBodyToBuffer,
  PreviewTimeoutError,
} from "./s3PreviewBody.js";

describe("s3PreviewBody", () => {
  it("reads inline string and byte bodies within the cap", async () => {
    await expect(previewBodyToBuffer("hello", 5)).resolves.toEqual(Buffer.from("hello"));
    await expect(previewBodyToBuffer(new Uint8Array([1, 2, 3]), 3)).resolves.toEqual(
      Buffer.from([1, 2, 3]),
    );
    await expect(
      previewBodyToBuffer(new DataView(new Uint8Array([4, 5]).buffer), 2),
    ).resolves.toEqual(Buffer.from([4, 5]));
  });

  it("rejects inline and streamed bodies that exceed the byte cap", async () => {
    await expect(previewBodyToBuffer("hello", 4)).rejects.toBeInstanceOf(PreviewByteLimitError);
    await expect(previewBodyToBuffer(Readable.from(["ab", "cd"]), 3)).rejects.toBeInstanceOf(
      PreviewByteLimitError,
    );
  });

  it("reads Blob-like bodies without reading oversized declared sizes", async () => {
    const oversizeBlob = {
      size: 10,
      arrayBuffer: vi.fn<() => Promise<ArrayBuffer>>(async () => new ArrayBuffer(0)),
    };
    await expect(previewBodyToBuffer(oversizeBlob, 5)).rejects.toBeInstanceOf(
      PreviewByteLimitError,
    );
    expect(oversizeBlob.arrayBuffer).not.toHaveBeenCalled();

    const blob = {
      size: 4,
      arrayBuffer: vi.fn<() => Promise<ArrayBuffer>>(
        async () => new Uint8Array([1, 2, 3, 4]).buffer,
      ),
    };
    await expect(previewBodyToBuffer(blob, 4)).resolves.toEqual(Buffer.from([1, 2, 3, 4]));
    expect(blob.arrayBuffer).toHaveBeenCalledOnce();
  });

  it("reads Node, Web, sync iterable, and async iterable bodies", async () => {
    await expect(previewBodyToBuffer(Readable.from(["node"]), 4)).resolves.toEqual(
      Buffer.from("node"),
    );
    await expect(
      previewBodyToBuffer(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("web"));
            controller.close();
          },
        }),
        3,
      ),
    ).resolves.toEqual(Buffer.from("web"));
    await expect(previewBodyToBuffer(["sync"], 4)).resolves.toEqual(Buffer.from("sync"));
    await expect(previewBodyToBuffer(asyncIterable(["async"]), 5)).resolves.toEqual(
      Buffer.from("async"),
    );
  });

  it("rejects unreadable bodies and timed-out Blob-like bodies", async () => {
    await expect(previewBodyToBuffer({ nope: true }, 10)).rejects.toThrow(
      "Provider did not return a readable preview body.",
    );
    await expect(
      previewBodyToBuffer(
        {
          size: 1,
          arrayBuffer: () => new Promise<ArrayBuffer>(() => undefined),
        },
        10,
        1,
      ),
    ).rejects.toBeInstanceOf(PreviewTimeoutError);
  });
});

async function* asyncIterable(chunks: string[]): AsyncIterable<string> {
  for (const chunk of chunks) {
    yield chunk;
  }
}
