import { Readable, Transform } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";

export async function bodyToReadable(body: unknown): Promise<NodeJS.ReadableStream> {
  if (body instanceof Readable) {
    return body;
  }
  if (isWebReadableStream(body)) {
    return Readable.fromWeb(body);
  }
  if (isStreamingBlobLike(body)) {
    return Readable.fromWeb(body.stream());
  }
  if (Buffer.isBuffer(body)) {
    return Readable.from([body]);
  }
  if (body instanceof Uint8Array) {
    return Readable.from([body]);
  }
  if (body instanceof ArrayBuffer) {
    return Readable.from([Buffer.from(body)]);
  }
  if (ArrayBuffer.isView(body)) {
    return Readable.from([Buffer.from(body.buffer, body.byteOffset, body.byteLength)]);
  }
  if (typeof body === "string") {
    return Readable.from([body]);
  }
  if (isAsyncIterable(body)) {
    return Readable.from(body);
  }
  if (isIterable(body)) {
    return Readable.from(body);
  }
  throw new Error("Provider did not return a readable object body.");
}

export function progressTransform(onProgress: (bytes: number) => void): Transform {
  return new Transform({
    writableObjectMode: true,
    transform(chunk: unknown, _encoding, callback) {
      const buffer = transferChunkToBuffer(chunk);
      if (!buffer) {
        callback(new Error("Provider returned unsupported object body chunk."));
        return;
      }
      onProgress(buffer.byteLength);
      callback(undefined, buffer);
    },
  });
}

function isWebReadableStream(body: unknown): body is NodeReadableStream {
  return Boolean(
    body &&
    typeof body === "object" &&
    typeof (body as { getReader?: unknown }).getReader === "function",
  );
}

function isStreamingBlobLike(body: unknown): body is { stream: () => NodeReadableStream } {
  return Boolean(
    body && typeof body === "object" && typeof (body as { stream?: unknown }).stream === "function",
  );
}

function isAsyncIterable(body: unknown): body is AsyncIterable<unknown> {
  return Boolean(
    body &&
    (typeof body === "object" || typeof body === "function") &&
    typeof (body as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === "function",
  );
}

function isIterable(body: unknown): body is Iterable<unknown> {
  return Boolean(
    body &&
    (typeof body === "object" || typeof body === "function") &&
    typeof (body as { [Symbol.iterator]?: unknown })[Symbol.iterator] === "function",
  );
}

function transferChunkToBuffer(chunk: unknown): Buffer | undefined {
  if (Buffer.isBuffer(chunk)) {
    return chunk;
  }
  if (typeof chunk === "string") {
    return Buffer.from(chunk);
  }
  if (chunk instanceof Uint8Array) {
    return Buffer.from(chunk);
  }
  if (chunk instanceof ArrayBuffer) {
    return Buffer.from(chunk);
  }
  if (ArrayBuffer.isView(chunk)) {
    return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  }
  return undefined;
}
