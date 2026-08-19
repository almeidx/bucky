import { DEFAULT_IMAGE_PIXEL_LIMIT, DEFAULT_PREVIEW_BYTE_LIMIT } from "../../shared/constants.js";
import { formatCount } from "../../shared/model.js";
import { type PreviewResult } from "../../shared/types.js";
import { PreviewByteLimitError, PreviewTimeoutError } from "./s3PreviewBody.js";
import {
  genericBinaryImagePreviewInfo,
  imagePreviewInfo,
  type ImagePreviewInfo,
} from "./s3PreviewImage.js";
import { isTextual, textualPreviewKind } from "./s3PreviewTextClassification.js";
import { decodePreviewText } from "./s3PreviewTextDecoding.js";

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

export function previewImageResult(
  input: {
    bytes: Buffer;
    contentType: string | undefined;
    key: string;
  },
  detectedImage?: ImagePreviewInfo,
): PreviewResult {
  const image = detectedImage ?? imagePreviewInfo(input.bytes, input.contentType ?? "", input.key);
  if (!image) {
    return {
      kind: "unsupported",
      title: input.key,
      contentType: input.contentType,
      bytesFetched: input.bytes.byteLength,
      message: "Unsupported image preview format. Download the object to inspect it.",
    };
  }
  if (image.width * image.height > DEFAULT_IMAGE_PIXEL_LIMIT) {
    return {
      kind: "too-large",
      title: input.key,
      contentType: input.contentType,
      bytesFetched: input.bytes.byteLength,
      message: `Image dimensions ${formatCount(image.width)} x ${formatCount(image.height)} exceed the preview pixel cap. Download it to inspect the full content.`,
    };
  }
  return {
    kind: "image",
    title: input.key,
    contentType: input.contentType,
    bytesFetched: input.bytes.byteLength,
    dataUrl: `data:${image.mediaType};base64,${input.bytes.toString("base64")}`,
  };
}

export function previewTextResult(input: {
  bytes: Buffer;
  contentType: string | undefined;
  key: string;
}): PreviewResult {
  const text = decodePreviewText(input.bytes, input.contentType);
  if (text === undefined) {
    return {
      kind: "unsupported",
      title: input.key,
      contentType: input.contentType,
      bytesFetched: input.bytes.byteLength,
      message: "Text preview could not be decoded safely. Download the object to inspect it.",
    };
  }
  return {
    kind: textualPreviewKind(input.contentType, input.key),
    title: input.key,
    contentType: input.contentType,
    bytesFetched: input.bytes.byteLength,
    text,
  };
}
