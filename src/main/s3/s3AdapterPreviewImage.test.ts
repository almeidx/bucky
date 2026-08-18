import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import {
  gifHeader,
  jpegHeader,
  jpegHeaderWithMetadataSegment,
  jpegHeaderWithPaddingBytes,
  jpegHeaderWithRestartMarker,
  pngHeader,
  webpHeader,
  webpLosslessHeader,
  webpLossyHeader,
} from "./s3AdapterPreviewImageFixtures.js";
import { mockPreviewObject } from "./s3AdapterPreviewTestHarness.js";
import { createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter preview image", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("previews only images within the pixel budget", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/png", pngHeader(32, 32));
    mockPreviewObject("image/png", pngHeader(100_000, 100_000));

    const small = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "small.png",
    });
    const huge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "huge.png",
    });

    expect(small).toEqual(expect.objectContaining({ kind: "image" }));
    expect(huge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        message: expect.stringContaining("preview pixel cap"),
      }),
    );
  });

  it("previews extensionless generic PNG payloads without replacing provider metadata", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("application/octet-stream", pngHeader(48, 32));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "extensionless",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "image",
        contentType: "application/octet-stream",
        dataUrl: expect.stringMatching(/^data:image\/png;base64,/u),
      }),
    );
  });

  it("recognizes common image dimensions before rendering previews", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/gif", gifHeader(48, 32));
    mockPreviewObject("image/jpeg", jpegHeader(48, 32));
    mockPreviewObject("image/webp", webpHeader(48, 32));
    mockPreviewObject("image/svg+xml", Buffer.from("<svg></svg>"));

    const gif = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "image.gif",
    });
    const jpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "image.jpg",
    });
    const webp = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "image.webp",
    });
    const svg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "image.svg",
    });

    expect(gif.kind).toBe("image");
    expect(jpeg.kind).toBe("image");
    expect(webp.kind).toBe("image");
    expect(svg).toEqual(expect.objectContaining({ kind: "unsupported" }));
  });

  it("uses the detected image media type for preview data URLs", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/svg+xml", pngHeader(48, 32));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "misleading-type.png",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "image",
        contentType: "image/svg+xml",
        dataUrl: expect.stringMatching(/^data:image\/png;base64,/u),
      }),
    );
    expect(preview.dataUrl).not.toContain("image/svg+xml");
  });

  it("prefers image byte signatures over conflicting provider content types", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/png", jpegHeader(48, 32));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "extensionless",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "image",
        contentType: "image/png",
        dataUrl: expect.stringMatching(/^data:image\/jpeg;base64,/u),
      }),
    );
  });

  it("recognizes JPEG dimensions after bounded metadata segments", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/jpeg", jpegHeaderWithMetadataSegment(72, 44));
    mockPreviewObject("image/jpeg", jpegHeaderWithRestartMarker(96, 54));
    mockPreviewObject("image/jpeg", jpegHeaderWithPaddingBytes(88, 50));

    const jpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "metadata-first.jpg",
    });
    const restart = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "restart-marker.jpg",
    });
    const padded = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "padded-marker.jpg",
    });

    expect(jpeg.kind).toBe("image");
    expect(restart.kind).toBe("image");
    expect(padded.kind).toBe("image");
  });

  it("recognizes lossy and lossless WebP dimensions before rendering previews", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/webp", webpLossyHeader(64, 40));
    mockPreviewObject("image/webp", webpLosslessHeader(80, 48));

    const lossy = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "lossy.webp",
    });
    const lossless = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "lossless.webp",
    });

    expect(lossy.kind).toBe("image");
    expect(lossless.kind).toBe("image");
  });
});
