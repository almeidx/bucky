import type { PreviewResult } from "../../../../shared/types.js";
import { isSafeImagePreviewDataUrl } from "./previewOverlayPreviewModel.js";

export type PreviewOverlayBodyModel =
  | { kind: "loading"; message: string }
  | { alt: string; dataUrl: string; kind: "image" }
  | { kind: "text"; text: string }
  | {
      downloadAriaLabel: string;
      downloadLabel: string;
      kind: "message";
      message: string;
    };

export function buildPreviewOverlayBodyModel(
  preview: PreviewResult | undefined,
): PreviewOverlayBodyModel {
  if (!preview) {
    return { kind: "loading", message: "Loading preview" };
  }
  if (preview.kind === "image" && isSafeImagePreviewDataUrl(preview.dataUrl)) {
    return { alt: preview.title, dataUrl: preview.dataUrl, kind: "image" };
  }
  if (preview.text !== undefined) {
    return { kind: "text", text: preview.text };
  }
  return {
    downloadAriaLabel: "Download object",
    downloadLabel: "Download",
    kind: "message",
    message: preview.message ?? "Preview unavailable.",
  };
}
