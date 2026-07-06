import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import { pngHeader } from "./s3AdapterPreviewTestHarness.js";

describe("S3Adapter preview text content types", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("falls back to key extension when provider preview content types are malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: "5" as unknown as number,
        ContentType: { malformed: true },
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
        ContentType: ["bad"],
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "hello.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        contentType: "text/plain",
        text: "hello",
      }),
    );
  });

  it("falls back from blank provider preview content types to key inference", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 24,
        ContentType: " \t ",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Readable.from([pngHeader(48, 32)]),
        ContentType: " \n ",
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "diagram.png",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "image",
        contentType: "image/png",
        dataUrl: expect.stringMatching(/^data:image\/png;base64,/u),
      }),
    );
  });
});
