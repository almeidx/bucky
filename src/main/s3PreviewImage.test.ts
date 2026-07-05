import { describe, expect, it } from "vitest";
import { imagePreviewInfo } from "./s3PreviewImage.js";

describe("s3PreviewImage", () => {
  it("detects PNG dimensions from the byte signature", () => {
    expect(imagePreviewInfo(pngBytes(640, 480), "application/octet-stream", "blob.bin")).toEqual({
      width: 640,
      height: 480,
      mediaType: "image/png",
    });
  });

  it("detects GIF dimensions from the byte signature", () => {
    expect(imagePreviewInfo(gifBytes(320, 240), "application/octet-stream", "blob.bin")).toEqual({
      width: 320,
      height: 240,
      mediaType: "image/gif",
    });
  });

  it("detects JPEG dimensions from start-of-frame markers", () => {
    expect(imagePreviewInfo(jpegBytes(1024, 768), "application/octet-stream", "photo.dat")).toEqual(
      {
        width: 1024,
        height: 768,
        mediaType: "image/jpeg",
      },
    );
  });

  it("detects WebP dimensions from VP8X headers", () => {
    expect(
      imagePreviewInfo(webpVp8xBytes(800, 600), "application/octet-stream", "image.raw"),
    ).toEqual({
      width: 800,
      height: 600,
      mediaType: "image/webp",
    });
  });

  it("rejects unsupported and zero-sized image payloads", () => {
    expect(imagePreviewInfo(Buffer.from("not-an-image"), "image/png", "image.png")).toBeUndefined();
    expect(imagePreviewInfo(pngBytes(0, 24), "image/png", "image.png")).toBeUndefined();
  });
});

function pngBytes(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

function gifBytes(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(10);
  Buffer.from("GIF89a").copy(bytes, 0);
  bytes.writeUInt16LE(width, 6);
  bytes.writeUInt16LE(height, 8);
  return bytes;
}

function jpegBytes(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(21);
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  bytes[2] = 0xff;
  bytes[3] = 0xc0;
  bytes.writeUInt16BE(17, 4);
  bytes[6] = 8;
  bytes.writeUInt16BE(height, 7);
  bytes.writeUInt16BE(width, 9);
  return bytes;
}

function webpVp8xBytes(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(30);
  Buffer.from("RIFF").copy(bytes, 0);
  Buffer.from("WEBP").copy(bytes, 8);
  Buffer.from("VP8X").copy(bytes, 12);
  writeUInt24LE(bytes, 24, width - 1);
  writeUInt24LE(bytes, 27, height - 1);
  return bytes;
}

function writeUInt24LE(bytes: Buffer, offset: number, value: number): void {
  bytes[offset] = value & 0xff;
  bytes[offset + 1] = (value >> 8) & 0xff;
  bytes[offset + 2] = (value >> 16) & 0xff;
}
