import type { PreviewResult } from "../../../../shared/types.js";

export function previewResult(patch: Partial<PreviewResult> = {}): PreviewResult {
  return {
    bytesFetched: 12,
    kind: "text",
    text: "ok",
    title: "manifest.json",
    ...patch,
  };
}
