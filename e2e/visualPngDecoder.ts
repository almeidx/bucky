import { inflateSync } from "node:zlib";

export type DecodedPng = {
  height: number;
  pixels: Uint8Array;
  width: number;
};

export function decodePng(buffer: Buffer): DecodedPng {
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!pngSignature.every((byte, index) => buffer[index] === byte)) {
    throw new Error("Visual smoke screenshot was not a PNG.");
  }

  let offset = pngSignature.length;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlaceMethod = 0;
  const idatChunks: Buffer[] = [];

  while (offset < buffer.length) {
    const chunkLength = buffer.readUInt32BE(offset);
    const chunkType = buffer.toString("ascii", offset + 4, offset + 8);
    const chunkStart = offset + 8;
    const chunk = buffer.subarray(chunkStart, chunkStart + chunkLength);
    offset = chunkStart + chunkLength + 4;

    if (chunkType === "IHDR") {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      bitDepth = chunk[8] ?? 0;
      colorType = chunk[9] ?? 0;
      interlaceMethod = chunk[12] ?? 0;
    } else if (chunkType === "IDAT") {
      idatChunks.push(chunk);
    } else if (chunkType === "IEND") {
      break;
    }
  }

  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (width <= 0 || height <= 0 || bitDepth !== 8 || channels === 0 || interlaceMethod !== 0) {
    throw new Error(
      `Unsupported visual smoke PNG format: ${width}x${height}/${bitDepth}/${colorType}.`,
    );
  }

  const stride = width * channels;
  const inflated = inflateSync(Buffer.concat(idatChunks));
  const minimumInflatedLength = (stride + 1) * height;
  if (inflated.length < minimumInflatedLength) {
    throw new Error("Visual smoke PNG data ended before all scanlines were decoded.");
  }

  const pixels = new Uint8Array(width * height * 4);
  const previous = new Uint8Array(stride);
  const current = new Uint8Array(stride);
  let sourceOffset = 0;

  for (let y = 0; y < height; y += 1) {
    const filter = inflated[sourceOffset] ?? 0;
    sourceOffset += 1;
    current.set(inflated.subarray(sourceOffset, sourceOffset + stride));
    sourceOffset += stride;
    unfilterScanline(current, previous, filter, channels);

    for (let x = 0; x < width; x += 1) {
      const sourceIndex = x * channels;
      const targetIndex = (y * width + x) * 4;
      pixels[targetIndex] = current[sourceIndex] ?? 0;
      pixels[targetIndex + 1] = current[sourceIndex + 1] ?? 0;
      pixels[targetIndex + 2] = current[sourceIndex + 2] ?? 0;
      pixels[targetIndex + 3] = channels === 4 ? (current[sourceIndex + 3] ?? 255) : 255;
    }

    previous.set(current);
  }

  return { height, pixels, width };
}

function unfilterScanline(
  scanline: Uint8Array,
  previous: Uint8Array,
  filter: number,
  bytesPerPixel: number,
): void {
  switch (filter) {
    case 0:
      return;
    case 1:
      for (let index = bytesPerPixel; index < scanline.length; index += 1) {
        scanline[index] = byte((scanline[index] ?? 0) + (scanline[index - bytesPerPixel] ?? 0));
      }
      return;
    case 2:
      for (let index = 0; index < scanline.length; index += 1) {
        scanline[index] = byte((scanline[index] ?? 0) + (previous[index] ?? 0));
      }
      return;
    case 3:
      for (let index = 0; index < scanline.length; index += 1) {
        const left = index >= bytesPerPixel ? (scanline[index - bytesPerPixel] ?? 0) : 0;
        const up = previous[index] ?? 0;
        scanline[index] = byte((scanline[index] ?? 0) + Math.floor((left + up) / 2));
      }
      return;
    case 4:
      for (let index = 0; index < scanline.length; index += 1) {
        const left = index >= bytesPerPixel ? (scanline[index - bytesPerPixel] ?? 0) : 0;
        const up = previous[index] ?? 0;
        const upperLeft = index >= bytesPerPixel ? (previous[index - bytesPerPixel] ?? 0) : 0;
        scanline[index] = byte((scanline[index] ?? 0) + paethPredictor(left, up, upperLeft));
      }
      return;
    default:
      throw new Error(`Unsupported visual smoke PNG filter: ${filter}.`);
  }
}

function byte(value: number): number {
  return value % 256;
}

function paethPredictor(left: number, up: number, upperLeft: number): number {
  const prediction = left + up - upperLeft;
  const leftDistance = Math.abs(prediction - left);
  const upDistance = Math.abs(prediction - up);
  const upperLeftDistance = Math.abs(prediction - upperLeft);
  if (leftDistance <= upDistance && leftDistance <= upperLeftDistance) {
    return left;
  }
  return upDistance <= upperLeftDistance ? up : upperLeft;
}
