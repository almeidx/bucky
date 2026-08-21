import type { ReadableStream as NodeReadableStream } from "node:stream/web";

export function isWebReadableStream(body: unknown): body is NodeReadableStream {
  return Boolean(
    body &&
    typeof body === "object" &&
    typeof (body as { getReader?: unknown }).getReader === "function",
  );
}

export function isAsyncIterable(body: unknown): body is AsyncIterable<unknown> {
  return Boolean(
    body &&
    (typeof body === "object" || typeof body === "function") &&
    typeof (body as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === "function",
  );
}

export function isIterable(body: unknown): body is Iterable<unknown> {
  return Boolean(
    body &&
    (typeof body === "object" || typeof body === "function") &&
    typeof (body as { [Symbol.iterator]?: unknown })[Symbol.iterator] === "function",
  );
}
