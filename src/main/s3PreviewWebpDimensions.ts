import {
  dimensionsOrUndefined,
  type ImageDimensions,
} from "./s3PreviewImageDimensionPrimitives.js";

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
