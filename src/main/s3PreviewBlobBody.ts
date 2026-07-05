import { PreviewByteLimitError, PreviewTimeoutError } from "./s3PreviewBodyErrors.js";

export async function blobPreviewBodyToBuffer(
  body: unknown,
  limit: number,
  timeoutMs: number,
): Promise<Buffer | undefined> {
  if (!isSizedBlobLike(body)) {
    return undefined;
  }
  if (body.size > limit) {
    throw new PreviewByteLimitError();
  }
  const buffer = Buffer.from(await previewTimeout(body.arrayBuffer(), timeoutMs));
  if (buffer.byteLength > limit) {
    throw new PreviewByteLimitError();
  }
  return buffer;
}

async function previewTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  let rejectTimeout: (error: PreviewTimeoutError) => void = () => undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    rejectTimeout = reject;
  });
  const timeout = setTimeout(() => {
    rejectTimeout(new PreviewTimeoutError());
  }, timeoutMs);
  try {
    return await Promise.race([operation, timeoutPromise]);
  } finally {
    clearTimeout(timeout);
  }
}

function isSizedBlobLike(body: unknown): body is {
  size: number;
  arrayBuffer: () => Promise<ArrayBuffer>;
} {
  return Boolean(
    body &&
    typeof body === "object" &&
    typeof (body as { size?: unknown }).size === "number" &&
    Number.isFinite((body as { size: number }).size) &&
    (body as { size: number }).size >= 0 &&
    typeof (body as { arrayBuffer?: unknown }).arrayBuffer === "function",
  );
}
