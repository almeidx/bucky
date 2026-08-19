import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PREVIEW_BYTE_LIMIT, DEFAULT_PREVIEW_TIMEOUT_MS } from "../../shared/constants.js";
import type { ConnectionId, PreviewRequest } from "../../shared/types.js";
import { pngHeader } from "./s3AdapterPreviewImageFixtures.js";
import { hangingPreviewReadable, mockPreviewObject } from "./s3AdapterPreviewTestHarness.js";
import {
  awsMock,
  createAdapter,
  previewCodecMock,
  resetS3AdapterTestHarnessMocks,
} from "./s3AdapterTestHarness.js";

const previewRequest = (key: string): PreviewRequest => ({
  connectionId: "conn" as ConnectionId,
  bucket: "bucket",
  key,
});

describe("S3Adapter preview", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  describe("bodies", () => {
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

      const text = await adapter.preview(previewRequest("hello.txt"));

      awsMock.send
        .mockResolvedValueOnce({
          ContentLength: 10_000_000,
          ContentType: "application/octet-stream",
          Metadata: {},
        })
        .mockResolvedValueOnce({});

      const tooLarge = await adapter.preview(previewRequest("large.bin"));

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

      const preview = await adapter.preview(previewRequest("hello.txt"));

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

      const text = await adapter.preview(previewRequest("inline.txt"));
      const tooLarge = await adapter.preview(previewRequest("inline-large.txt"));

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

  describe("text", () => {
    it("passes abort signals to preview metadata and body requests", async () => {
      const adapter = await createAdapter();
      const controller = new AbortController();
      mockPreviewObject("text/plain", Buffer.from("hello"));

      await adapter.preview(previewRequest("hello.txt"), { abortSignal: controller.signal });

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

      const malformedJpeg = await adapter.preview(previewRequest("binary.bin"));
      const weakGif = await adapter.preview(previewRequest("binary-object"));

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

      const preview = await adapter.preview(previewRequest("binary-object"));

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

      const preview = await adapter.preview(previewRequest("notes.txt"));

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

      const preview = await adapter.preview(previewRequest("empty.txt"));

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

      const preview = await adapter.preview(previewRequest("controls.log"));

      expect(preview).toEqual(
        expect.objectContaining({
          kind: "log",
          text: "safe\\u000d\\u001b[31m\\u0000\nnext",
        }),
      );
    });

    it("wires the shared textual classifier into preview result kinds", async () => {
      const adapter = await createAdapter();
      mockPreviewObject("text/plain", Buffer.from('{"ok":true}'));

      const preview = await adapter.preview(previewRequest("report.json"));

      expect(preview).toEqual(expect.objectContaining({ kind: "json", text: '{"ok":true}' }));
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

      const preview = await adapter.preview(previewRequest("hello.txt"));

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

      const preview = await adapter.preview(previewRequest("diagram.png"));

      expect(preview).toEqual(
        expect.objectContaining({
          kind: "image",
          contentType: "image/png",
          dataUrl: expect.stringMatching(/^data:image\/png;base64,/u),
        }),
      );
    });
  });

  describe("images", () => {
    it("previews only images within the pixel budget", async () => {
      const adapter = await createAdapter();
      mockPreviewObject("image/png", pngHeader(32, 32));
      mockPreviewObject("image/png", pngHeader(100_000, 100_000));

      const small = await adapter.preview(previewRequest("small.png"));
      const huge = await adapter.preview(previewRequest("huge.png"));

      expect(small).toEqual(expect.objectContaining({ kind: "image" }));
      expect(huge).toEqual(
        expect.objectContaining({
          kind: "too-large",
          message: expect.stringContaining("preview pixel cap"),
        }),
      );
    });

    it("uses the detected image media type for preview data URLs", async () => {
      const adapter = await createAdapter();
      mockPreviewObject("image/svg+xml", pngHeader(48, 32));

      const preview = await adapter.preview(previewRequest("misleading-type.png"));

      expect(preview).toEqual(
        expect.objectContaining({
          kind: "image",
          contentType: "image/svg+xml",
          dataUrl: expect.stringMatching(/^data:image\/png;base64,/u),
        }),
      );
      expect(preview.dataUrl).not.toContain("image/svg+xml");
    });

    it("reports unreadable image headers as unsupported previews", async () => {
      const adapter = await createAdapter();
      mockPreviewObject("image/png", Buffer.from("not-a-png"));

      const preview = await adapter.preview(previewRequest("bad-signature.png"));

      expect(preview).toEqual(
        expect.objectContaining({
          kind: "unsupported",
          message: "Unsupported image preview format. Download the object to inspect it.",
        }),
      );
    });
  });

  describe("failures", () => {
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

      const tooLarge = await adapter.preview(previewRequest("streaming.log"));

      previewCodecMock.decode.mockImplementationOnce(() => {
        throw new Error("decode failed");
      });
      mockPreviewObject("text/plain", Buffer.from([0xff]));

      const unsupported = await adapter.preview(previewRequest("bad.txt"));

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

      const preview = await adapter.preview(previewRequest("broken.log"));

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

    describe("timeouts", () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it("falls back when preview body reads time out", async () => {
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

        const pending = adapter.preview(previewRequest("slow.log"));
        await vi.advanceTimersByTimeAsync(DEFAULT_PREVIEW_TIMEOUT_MS + 1);

        await expect(pending).resolves.toEqual(
          expect.objectContaining({
            kind: "error",
            message: expect.stringContaining("timed out"),
          }),
        );
      });

      it("falls back when Blob-like preview bodies time out", async () => {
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

        const pending = adapter.preview(previewRequest("slow-blob.log"));
        await vi.advanceTimersByTimeAsync(DEFAULT_PREVIEW_TIMEOUT_MS + 1);

        await expect(pending).resolves.toEqual(
          expect.objectContaining({
            kind: "error",
            message: expect.stringContaining("timed out"),
          }),
        );
        expect(body.arrayBuffer).toHaveBeenCalled();
      });
    });
  });

  it.each([
    {
      label: "non-object requests",
      request: null as unknown as PreviewRequest,
      message: "Preview request must be an object.",
    },
    {
      label: "blank connection ids",
      request: { connectionId: " ", bucket: "bucket", key: "hello.txt" } as PreviewRequest,
      message: "Connection id must not be empty.",
    },
    {
      label: "non-string buckets",
      request: {
        connectionId: "conn" as ConnectionId,
        bucket: ["bucket"],
        key: "hello.txt",
      } as unknown as PreviewRequest,
      message: "Bucket must be a string.",
    },
    {
      label: "empty object keys",
      request: { connectionId: "conn" as ConnectionId, bucket: "bucket", key: "" },
      message: "Object key must not be empty.",
    },
  ])("rejects preview $label before provider reads", async ({ request, message }) => {
    const adapter = await createAdapter();

    await expect(adapter.preview(request)).rejects.toThrow(message);

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
