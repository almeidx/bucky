import { Readable } from "node:stream";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  awsMock,
  createAdapter,
  previewCodecMock,
  resetS3AdapterTestHarnessMocks,
} from "./s3AdapterTestHarness.js";
import { hangingPreviewReadable, mockPreviewObject } from "./s3AdapterPreviewTestHarness.js";
import { DEFAULT_PREVIEW_BYTE_LIMIT, DEFAULT_PREVIEW_TIMEOUT_MS } from "../../shared/constants.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter preview text failures", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("falls back when preview streams exceed caps or text cannot decode safely", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 1,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Readable.from([Buffer.alloc(DEFAULT_PREVIEW_BYTE_LIMIT + 1)]),
        ContentType: "text/plain",
      });

    const tooLarge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "streaming.log",
    });

    previewCodecMock.decode.mockImplementationOnce(() => {
      throw new Error("decode failed");
    });
    mockPreviewObject("text/plain", Buffer.from([0xff]));

    const unsupported = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "bad.txt",
    });

    expect(tooLarge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        bytesFetched: DEFAULT_PREVIEW_BYTE_LIMIT,
      }),
    );
    expect(unsupported).toEqual(
      expect.objectContaining({
        kind: "unsupported",
        message: expect.stringContaining("could not be decoded safely"),
      }),
    );
  });

  it("falls back when preview body reads time out", async () => {
    vi.useFakeTimers();
    try {
      const adapter = await createAdapter();
      awsMock.send
        .mockResolvedValueOnce({
          ContentLength: 5,
          ContentType: "text/plain",
          Metadata: {},
        })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({
          Body: hangingPreviewReadable(),
          ContentType: "text/plain",
        });

      const pending = adapter.preview({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "slow.log",
      });
      await vi.advanceTimersByTimeAsync(DEFAULT_PREVIEW_TIMEOUT_MS + 1);

      await expect(pending).resolves.toEqual(
        expect.objectContaining({
          kind: "error",
          message: expect.stringContaining("timed out"),
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back when Blob-like preview bodies time out", async () => {
    vi.useFakeTimers();
    try {
      const adapter = await createAdapter();
      const body = {
        size: 5,
        arrayBuffer: vi.fn<() => Promise<ArrayBuffer>>(
          () => new Promise<ArrayBuffer>(() => undefined),
        ),
      };
      awsMock.send
        .mockResolvedValueOnce({
          ContentLength: 5,
          ContentType: "text/plain",
          Metadata: {},
        })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({
          Body: body,
          ContentType: "text/plain",
        });

      const pending = adapter.preview({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "slow-blob.log",
      });
      await vi.advanceTimersByTimeAsync(DEFAULT_PREVIEW_TIMEOUT_MS + 1);

      await expect(pending).resolves.toEqual(
        expect.objectContaining({
          kind: "error",
          message: expect.stringContaining("timed out"),
        }),
      );
      expect(body.arrayBuffer).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns a bounded preview error when object body reads fail", async () => {
    const adapter = await createAdapter();
    const body = new Readable({
      read() {
        this.destroy(new Error("read failed"));
      },
    });
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 5,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: body,
        ContentType: "text/plain",
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "broken.log",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "error",
        title: "broken.log",
        bytesFetched: 0,
        message:
          "Preview could not read object bytes safely. Download the object to inspect the full content.",
      }),
    );
  });
});
