import { DEFAULT_PREVIEW_TIMEOUT_MS } from "../../shared/constants.js";
import { blobPreviewBodyToBuffer } from "./s3PreviewBlobBody.js";
import { PreviewByteLimitError } from "./s3PreviewBodyErrors.js";
import { streamPreviewBodyToBuffer } from "./s3PreviewStreamBody.js";
export { PreviewByteLimitError, PreviewTimeoutError } from "./s3PreviewBodyErrors.js";

export async function previewBodyToBuffer(
  body: unknown,
  limit: number,
  timeoutMs = DEFAULT_PREVIEW_TIMEOUT_MS,
): Promise<Buffer> {
  if (!body) {
    return Buffer.alloc(0);
  }
  const inline = inlinePreviewBodyToBuffer(body);
  if (inline) {
    if (inline.byteLength > limit) {
      throw new PreviewByteLimitError();
    }
    return inline;
  }
  const blob = await blobPreviewBodyToBuffer(body, limit, timeoutMs);
  if (blob) {
    return blob;
  }
  return streamPreviewBodyToBuffer(body, limit, timeoutMs);
}

export function inlinePreviewBodyToBuffer(body: unknown): Buffer | undefined {
  if (Buffer.isBuffer(body)) {
    return body;
  }
  if (body instanceof Uint8Array) {
    return Buffer.from(body);
  }
  if (body instanceof ArrayBuffer) {
    return Buffer.from(body);
  }
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  }
  if (typeof body === "string") {
    return Buffer.from(body);
  }
  return undefined;
}
