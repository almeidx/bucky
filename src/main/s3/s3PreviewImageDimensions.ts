import {
  dimensionsOrUndefined,
  type ImageDimensions,
  type ImageMediaType,
} from "./s3PreviewImageDimensionPrimitives.js";
import { jpegDimensions } from "./s3PreviewJpegDimensions.js";
export type { ImageDimensions, ImageMediaType } from "./s3PreviewImageDimensionPrimitives.js";
export { jpegDimensions } from "./s3PreviewJpegDimensions.js";

export function imageDimensionsFromSignature(
  bytes: Buffer,
): { dimensions: ImageDimensions; mediaType: ImageMediaType } | undefined {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return imageDimensionsWithMediaType(pngDimensions(bytes), "image/png");
  }
  if (hasGifSignature(bytes)) {
    return imageDimensionsWithMediaType(gifDimensions(bytes), "image/gif");
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    return imageDimensionsWithMediaType(jpegDimensions(bytes), "image/jpeg");
  }
  if (
    bytes.subarray(0, 4).equals(Buffer.from("RIFF")) &&
    bytes.subarray(8, 12).equals(Buffer.from("WEBP"))
  ) {
    return imageDimensionsWithMediaType(webpDimensions(bytes), "image/webp");
  }
  return undefined;
}

export function pngDimensions(bytes: Buffer): ImageDimensions | undefined {
  if (
    bytes.byteLength < 24 ||
    !bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return undefined;
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  return dimensionsOrUndefined(width, height);
}

export function gifDimensions(bytes: Buffer): ImageDimensions | undefined {
  if (bytes.byteLength < 10 || !hasGifSignature(bytes)) {
    return undefined;
  }
  return dimensionsOrUndefined(bytes.readUInt16LE(6), bytes.readUInt16LE(8));
}

function hasGifSignature(bytes: Buffer): boolean {
  const signature = bytes.subarray(0, 6).toString("ascii");
  return signature === "GIF87a" || signature === "GIF89a";
}

function imageDimensionsWithMediaType(
  dimensions: ImageDimensions | undefined,
  mediaType: ImageMediaType,
): { dimensions: ImageDimensions; mediaType: ImageMediaType } | undefined {
  return dimensions ? { dimensions, mediaType } : undefined;
}

export function webpDimensions(bytes: Buffer): ImageDimensions | undefined {
  if (
    bytes.byteLength < 30 ||
    !bytes.subarray(0, 4).equals(Buffer.from("RIFF")) ||
    !bytes.subarray(8, 12).equals(Buffer.from("WEBP"))
  ) {
    return undefined;
  }
  const chunk = bytes.subarray(12, 16).toString("ascii");
  if (chunk === "VP8X" && bytes.byteLength >= 30) {
    return dimensionsOrUndefined(1 + readUInt24LE(bytes, 24), 1 + readUInt24LE(bytes, 27));
  }
  if (chunk === "VP8 " && bytes.byteLength >= 30) {
    return dimensionsOrUndefined(bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff);
  }
  if (chunk === "VP8L" && bytes.byteLength >= 25 && bytes[20] === 0x2f) {
    const b0 = bytes[21]!;
    const b1 = bytes[22]!;
    const b2 = bytes[23]!;
    const b3 = bytes[24]!;
    return dimensionsOrUndefined(
      1 + (((b1 & 0x3f) << 8) | b0),
      1 + ((b3 << 6) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
    );
  }
  return undefined;
}

function readUInt24LE(bytes: Buffer, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16);
}
