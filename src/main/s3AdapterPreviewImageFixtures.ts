export function pngHeader(width: number, height: number): Buffer {
  const header = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(header, 0);
  header.writeUInt32BE(13, 8);
  header.write("IHDR", 12, "ascii");
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  return header;
}

export function gifHeader(width: number, height: number): Buffer {
  const header = Buffer.alloc(10);
  header.write("GIF89a", 0, "ascii");
  header.writeUInt16LE(width, 6);
  header.writeUInt16LE(height, 8);
  return header;
}

export function jpegHeader(width: number, height: number): Buffer {
  return Buffer.from([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03,
    0x01,
    0x11,
    0x00,
    0x02,
    0x11,
    0x00,
    0x03,
    0x11,
    0x00,
  ]);
}

export function jpegHeaderWithMetadataSegment(width: number, height: number): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x42, 0x4b]),
    jpegHeader(width, height).subarray(2),
  ]);
}

export function jpegHeaderWithRestartMarker(width: number, height: number): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xd0]),
    jpegHeader(width, height).subarray(2),
  ]);
}

export function jpegHeaderWithPaddingBytes(width: number, height: number): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0x42, 0x4b, 0x00]),
    jpegHeader(width, height).subarray(2),
  ]);
}

export function jpegScanStartHeader(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 0, 0, 0, 0, 0, 0, 0]);
}

export function truncatedJpegSegmentHeader(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
}

export function malformedJpegSegmentHeader(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01, 0, 0, 0, 0, 0, 0]);
}

export function shortJpegStartOfFrameHeader(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x02]);
}

export function webpHeader(width: number, height: number): Buffer {
  const header = Buffer.alloc(30);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(22, 4);
  header.write("WEBP", 8, "ascii");
  header.write("VP8X", 12, "ascii");
  header.writeUInt32LE(10, 16);
  writeUInt24LE(header, 24, width - 1);
  writeUInt24LE(header, 27, height - 1);
  return header;
}

export function malformedWebpSignature(): Buffer {
  const header = Buffer.alloc(30);
  header.write("RIFX", 0, "ascii");
  header.write("WEBP", 8, "ascii");
  header.write("VP8X", 12, "ascii");
  return header;
}

export function webpLossyHeader(width: number, height: number): Buffer {
  const header = Buffer.alloc(30);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(22, 4);
  header.write("WEBP", 8, "ascii");
  header.write("VP8 ", 12, "ascii");
  header.writeUInt32LE(10, 16);
  header.writeUInt16LE(width, 26);
  header.writeUInt16LE(height, 28);
  return header;
}

export function webpLosslessHeader(width: number, height: number): Buffer {
  const header = Buffer.alloc(30);
  const encodedWidth = width - 1;
  const encodedHeight = height - 1;
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(22, 4);
  header.write("WEBP", 8, "ascii");
  header.write("VP8L", 12, "ascii");
  header.writeUInt32LE(5, 16);
  header[20] = 0x2f;
  header[21] = encodedWidth & 0xff;
  header[22] = ((encodedWidth >> 8) & 0x3f) | ((encodedHeight & 0x03) << 6);
  header[23] = (encodedHeight >> 2) & 0xff;
  header[24] = (encodedHeight >> 10) & 0xff;
  return header;
}

function writeUInt24LE(buffer: Buffer, offset: number, value: number): void {
  buffer[offset] = value & 0xff;
  buffer[offset + 1] = (value >> 8) & 0xff;
  buffer[offset + 2] = (value >> 16) & 0xff;
}
