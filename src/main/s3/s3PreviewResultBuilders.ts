import { DEFAULT_PREVIEW_BYTE_LIMIT } from "../../shared/constants.js";
import type { PreviewResult } from "../../shared/types.js";
import { PreviewByteLimitError, PreviewTimeoutError } from "./s3PreviewBody.js";
import { genericBinaryImagePreviewInfo } from "./s3PreviewImage.js";
import { previewImageResult } from "./s3PreviewImageResult.js";
import { isTextual } from "./s3PreviewTextClassification.js";
import { previewTextResult } from "./s3PreviewTextResult.js";

export function previewTooLargeResult(input: {
  key: string;
  contentType: string | undefined;
  bytesFetched: number;
}): PreviewResult {
  return {
    kind: "too-large",
    title: input.key,
    bytesFetched: input.bytesFetched,
    contentType: input.contentType,
    message: "Object exceeds the preview byte cap. Download it to inspect the full content.",
  };
}

export function previewReadErrorResult(
  error: unknown,
  input: { contentType: string | undefined; key: string },
): PreviewResult {
  if (error instanceof PreviewByteLimitError) {
    return previewTooLargeResult({
      key: input.key,
      contentType: input.contentType,
      bytesFetched: DEFAULT_PREVIEW_BYTE_LIMIT,
    });
  }
  if (error instanceof PreviewTimeoutError) {
    return {
      kind: "error",
      title: input.key,
      contentType: input.contentType,
      bytesFetched: 0,
      message: "Preview timed out. Download the object to inspect the full content.",
    };
  }
  return {
    kind: "error",
    title: input.key,
    contentType: input.contentType,
    bytesFetched: 0,
    message:
      "Preview could not read object bytes safely. Download the object to inspect the full content.",
  };
}

export function previewResultFromBytes(input: {
  bytes: Buffer;
  contentType: string | undefined;
  key: string;
}): PreviewResult {
  if (input.contentType?.toLowerCase().startsWith("image/")) {
    return previewImageResult(input);
  }
  const detectedImage = genericBinaryImagePreviewInfo(input.bytes, input.contentType);
  if (detectedImage) {
    return previewImageResult(input, detectedImage);
  }
  if (isTextual(input.contentType, input.key)) {
    return previewTextResult(input);
  }
  return {
    kind: "unsupported",
    title: input.key,
    contentType: input.contentType,
    bytesFetched: input.bytes.byteLength,
    message: "Unsupported preview type. Download the object to inspect it.",
  };
}
