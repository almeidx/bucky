import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter preview iterable provider bodies", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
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
