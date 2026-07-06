import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import {
  jpegScanStartHeader,
  malformedJpegSegmentHeader,
  malformedWebpSignature,
  pngHeader,
  shortJpegStartOfFrameHeader,
  truncatedJpegSegmentHeader,
  webpHeader,
} from "./s3AdapterPreviewImageFixtures.js";
import { mockPreviewObject } from "./s3AdapterPreviewTestHarness.js";
import { createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter preview image fallbacks", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("falls back for malformed or zero-dimension image headers", async () => {
    const adapter = await createAdapter();
    const malformedWebp = webpHeader(48, 32);
    malformedWebp.write("VP8Z", 12, "ascii");
    mockPreviewObject("image/png", Buffer.from("not-a-png"));
    mockPreviewObject("image/png", pngHeader(0, 32));
    mockPreviewObject("image/gif", Buffer.from("GIF"));
    mockPreviewObject("image/jpeg", Buffer.from("not-a-jpeg"));
    mockPreviewObject("image/jpeg", jpegScanStartHeader());
    mockPreviewObject("image/jpeg", truncatedJpegSegmentHeader());
    mockPreviewObject("image/jpeg", malformedJpegSegmentHeader());
    mockPreviewObject("image/jpeg", shortJpegStartOfFrameHeader());
    mockPreviewObject("image/webp", malformedWebpSignature());
    mockPreviewObject("image/webp", malformedWebp);

    const invalidPng = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "bad-signature.png",
    });
    const png = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "zero.png",
    });
    const gif = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "short.gif",
    });
    const invalidJpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "bad-signature.jpg",
    });
    const jpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "scan-stop.jpg",
    });
    const truncatedJpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "truncated-segment.jpg",
    });
    const malformedJpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "bad-segment.jpg",
    });
    const shortStartOfFrameJpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "short-sof.jpg",
    });
    const badWebpSignature = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "bad-signature.webp",
    });
    const webp = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "unknown.webp",
    });

    for (const preview of [
      invalidPng,
      png,
      gif,
      invalidJpeg,
      jpeg,
      truncatedJpeg,
      malformedJpeg,
      shortStartOfFrameJpeg,
      badWebpSignature,
      webp,
    ]) {
      expect(preview).toEqual(
        expect.objectContaining({
          kind: "unsupported",
          message: "Unsupported image preview format. Download the object to inspect it.",
        }),
      );
    }
  });
});
