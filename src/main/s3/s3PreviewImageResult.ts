import { DEFAULT_IMAGE_PIXEL_LIMIT } from "../../shared/constants.js";
import { formatCount } from "../../shared/model.js";
import type { PreviewResult } from "../../shared/types.js";
import { imagePreviewInfo, type ImagePreviewInfo } from "./s3PreviewImage.js";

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
