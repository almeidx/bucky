import {
  gifDimensions,
  imageDimensionsFromSignature,
  jpegDimensions,
  pngDimensions,
  webpDimensions,
  type ImageDimensions,
  type ImageMediaType,
} from "./s3PreviewImageDimensions.js";

export type ImagePreviewInfo = {
  width: number;
  height: number;
  mediaType: ImageMediaType;
};

export function imagePreviewInfo(
  bytes: Buffer,
  contentType: string,
  key: string,
): ImagePreviewInfo | undefined {
  const detected = imagePreviewInfoFromBytes(bytes);
  if (detected) {
    return detected;
  }
  const lowerType = contentType.toLowerCase();
  const lowerKey = key.toLowerCase();
  if (lowerType.includes("png") || lowerKey.endsWith(".png")) {
    return imagePreviewInfoOrUndefined(pngDimensions(bytes), "image/png");
  }
  if (lowerType.includes("gif") || lowerKey.endsWith(".gif")) {
    return imagePreviewInfoOrUndefined(gifDimensions(bytes), "image/gif");
  }
  if (lowerType.includes("jpeg") || lowerType.includes("jpg") || /\.jpe?g$/iu.test(lowerKey)) {
    return imagePreviewInfoOrUndefined(jpegDimensions(bytes), "image/jpeg");
  }
  if (lowerType.includes("webp") || lowerKey.endsWith(".webp")) {
    return imagePreviewInfoOrUndefined(webpDimensions(bytes), "image/webp");
  }
  return undefined;
}

export function genericBinaryImagePreviewInfo(
  bytes: Buffer,
  contentType: string | undefined,
): ImagePreviewInfo | undefined {
  const mediaType = contentType?.split(";", 1)[0]?.trim().toLowerCase();
  return mediaType === "application/octet-stream" ? imagePreviewInfoFromBytes(bytes) : undefined;
}

function imagePreviewInfoFromBytes(bytes: Buffer): ImagePreviewInfo | undefined {
  const detected = imageDimensionsFromSignature(bytes);
  return detected ? { ...detected.dimensions, mediaType: detected.mediaType } : undefined;
}

function imagePreviewInfoOrUndefined(
  dimensions: ImageDimensions | undefined,
  mediaType: ImagePreviewInfo["mediaType"],
): ImagePreviewInfo | undefined {
  return dimensions ? { ...dimensions, mediaType } : undefined;
}
