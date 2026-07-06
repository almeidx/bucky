import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { PreviewByteLimitError, PreviewTimeoutError } from "./s3PreviewBodyErrors.js";

export async function streamPreviewBodyToBuffer(
  body: unknown,
  limit: number,
  timeoutMs: number,
): Promise<Buffer> {
  const stream = previewBodyToReadable(body);
  let rejectTimeout: (error: PreviewTimeoutError) => void = () => undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    rejectTimeout = reject;
  });
  const timeout = setTimeout(() => {
    const error = new PreviewTimeoutError();
    stream.destroy(error);
    rejectTimeout(error);
  }, timeoutMs);
  try {
    return await Promise.race([readStreamToBuffer(stream, limit), timeoutPromise]);
  } finally {
    clearTimeout(timeout);
  }
}

function previewBodyToReadable(body: unknown): Readable {
  if (body instanceof Readable) {
    return body;
  }
  if (isWebReadableStream(body)) {
    return Readable.fromWeb(body);
  }
  if (isAsyncIterable(body)) {
    return Readable.from(body);
  }
  if (isIterable(body)) {
    return Readable.from(body);
  }
  throw new Error("Provider did not return a readable preview body.");
}

function isWebReadableStream(body: unknown): body is NodeReadableStream {
  return Boolean(
    body &&
    typeof body === "object" &&
    typeof (body as { getReader?: unknown }).getReader === "function",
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

async function readStreamToBuffer(stream: Readable, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.byteLength;
    if (total > limit) {
      throw new PreviewByteLimitError();
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}
