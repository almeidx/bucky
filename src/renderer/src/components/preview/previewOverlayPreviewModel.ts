import { formatBytes } from "../../../../shared/modelFormatting.js";
import type { PreviewResult } from "../../../../shared/types.js";
import type { PreviewRequestView } from "./previewOverlayTypes.js";

export function previewOverlayTitle(
  preview: PreviewResult | undefined,
  previewRequest: PreviewRequestView | undefined,
): string {
  return preview?.title ?? previewRequest?.key ?? "Preview";
}

export function previewOverlaySubtitle(preview: PreviewResult | undefined): string | undefined {
  return preview
    ? `${formatPreviewKind(preview)} · ${formatBytes(preview.bytesFetched)} read`
    : undefined;
}

export function formatPreviewKind(preview: PreviewResult): string {
  if (preview.kind === "image" && isSafeImagePreviewDataUrl(preview.dataUrl)) {
    return "Image preview";
  }
  if (preview.text !== undefined) {
    return "Text preview";
  }
  if (preview.kind === "error") {
    return "Preview error";
  }
  return "Preview";
}

export function isSafeImagePreviewDataUrl(value: string | undefined): value is string {
  return (
    typeof value === "string" &&
    /^data:image\/(?:gif|jpeg|png|webp);base64,[a-z0-9+/]+=*$/iu.test(value)
  );
}
