import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PREVIEW_BYTE_LIMIT } from "../../shared/constants.js";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter preview provider bodies", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("previews callable async and sync iterable provider bodies", async () => {
    const adapter = await createAdapter();
    const callableAsyncIterable = Object.assign(() => undefined, {
      async *[Symbol.asyncIterator]() {
        yield Buffer.from("callable ");
        yield "async";
      },
    });
    const callableIterable = Object.assign(() => undefined, {
      *[Symbol.iterator]() {
        yield Buffer.from("callable ");
        yield "sync";
      },
    });
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: callableAsyncIterable,
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: callableIterable,
        ContentType: "text/plain",
      });

    const asyncPreview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "callable-async.txt",
    });
    const syncPreview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "callable-sync.txt",
    });

    expect(asyncPreview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "callable async",
        bytesFetched: 14,
      }),
    );
    expect(syncPreview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "callable sync",
        bytesFetched: 13,
      }),
    );
  });

  it("previews sized Blob provider bodies without reading oversized blobs", async () => {
    const adapter = await createAdapter();
    const oversizeBlob = {
      size: DEFAULT_PREVIEW_BYTE_LIMIT + 1,
      arrayBuffer: vi.fn<() => Promise<ArrayBuffer>>(async () => new ArrayBuffer(0)),
    };
    const misreportedBlob = {
      size: 1,
      arrayBuffer: vi.fn<() => Promise<ArrayBuffer>>(
        async () => new Uint8Array(DEFAULT_PREVIEW_BYTE_LIMIT + 1).buffer,
      ),
    };
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: new Blob(["blob text"]),
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: oversizeBlob,
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: misreportedBlob,
        ContentType: "text/plain",
      });

    const text = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "blob.txt",
    });
    const tooLarge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "large-blob.txt",
    });
    const misreportedTooLarge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "misreported-blob.txt",
    });

    expect(text).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "blob text",
        bytesFetched: 9,
      }),
    );
    expect(tooLarge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        bytesFetched: DEFAULT_PREVIEW_BYTE_LIMIT,
      }),
    );
    expect(oversizeBlob.arrayBuffer).not.toHaveBeenCalled();
    expect(misreportedTooLarge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        bytesFetched: DEFAULT_PREVIEW_BYTE_LIMIT,
      }),
    );
    expect(misreportedBlob.arrayBuffer).toHaveBeenCalledOnce();
  });

  it("falls back when provider preview bodies are not readable", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: { unexpected: true },
        ContentType: "text/plain",
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "malformed-body.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "error",
        bytesFetched: 0,
        message:
          "Preview could not read object bytes safely. Download the object to inspect the full content.",
      }),
    );
  });

  it("previews ArrayBuffer views and sync iterable provider bodies", async () => {
    const adapter = await createAdapter();
    const viewBytes = new TextEncoder().encode("view text");
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: new DataView(viewBytes.buffer),
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: [Buffer.from("sync "), "chunks"],
        ContentType: "text/plain",
      });

    const view = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "view.txt",
    });
    const iterable = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "iterable.txt",
    });

    expect(view).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "view text",
        bytesFetched: 9,
      }),
    );
    expect(iterable).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "sync chunks",
        bytesFetched: 11,
      }),
    );
  });

  it("previews Buffer, ArrayBuffer, and async iterable provider bodies", async () => {
    const adapter = await createAdapter();
    const arrayBufferBytes = new TextEncoder().encode("array buffer text");
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Buffer.from("buffer text"),
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: arrayBufferBytes.buffer,
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: (async function* () {
          yield Buffer.from("async ");
          yield new Uint8Array([105, 116, 101, 114, 97, 98, 108, 101]);
        })(),
        ContentType: "text/plain",
      });

    const buffer = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "buffer.txt",
    });
    const arrayBuffer = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "array-buffer.txt",
    });
    const asyncIterable = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "async-iterable.txt",
    });

    expect(buffer).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "buffer text",
        bytesFetched: 11,
      }),
    );
    expect(arrayBuffer).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "array buffer text",
        bytesFetched: 17,
      }),
    );
    expect(asyncIterable).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "async iterable",
        bytesFetched: 14,
      }),
    );
  });
});
