import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PREVIEW_BYTE_LIMIT } from "../../shared/constants.js";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter preview inline provider bodies", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("previews web-readable provider bodies without requiring Node streams", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 5,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("hello"));
            controller.close();
          },
        }),
        ContentType: "text/plain",
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "hello.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "hello",
        bytesFetched: 5,
      }),
    );
  });

  it("previews inline provider string and byte bodies with the same byte cap", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: "inline text",
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: new Uint8Array(DEFAULT_PREVIEW_BYTE_LIMIT + 1),
        ContentType: "text/plain",
      });

    const text = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "inline.txt",
    });
    const tooLarge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "inline-large.txt",
    });

    expect(text).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "inline text",
        bytesFetched: 11,
      }),
    );
    expect(tooLarge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        bytesFetched: DEFAULT_PREVIEW_BYTE_LIMIT,
        contentType: "text/plain",
      }),
    );
  });
});
