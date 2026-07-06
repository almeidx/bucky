export type ImageMediaType = "image/gif" | "image/jpeg" | "image/png" | "image/webp";

export type ImageDimensions = {
  width: number;
  height: number;
};

export function dimensionsOrUndefined(width: number, height: number): ImageDimensions | undefined {
  return width > 0 && height > 0 ? { width, height } : undefined;
}
