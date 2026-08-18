import {
  dimensionsOrUndefined,
  type ImageDimensions,
  type ImageMediaType,
} from "./s3PreviewImageDimensionPrimitives.js";
import { jpegDimensions } from "./s3PreviewJpegDimensions.js";
import { webpDimensions } from "./s3PreviewWebpDimensions.js";

export type { ImageDimensions, ImageMediaType } from "./s3PreviewImageDimensionPrimitives.js";
export { jpegDimensions } from "./s3PreviewJpegDimensions.js";
export { webpDimensions } from "./s3PreviewWebpDimensions.js";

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
