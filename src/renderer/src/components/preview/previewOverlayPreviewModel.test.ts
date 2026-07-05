import { describe, expect, it } from "vitest";
import {
  formatPreviewKind,
  isSafeImagePreviewDataUrl,
  previewOverlaySubtitle,
  previewOverlayTitle,
} from "./previewOverlayPreviewModel.js";
import { previewResult } from "./previewOverlayModelTestFixtures.js";

describe("previewOverlayPreviewModel", () => {
  it("formats preview title, subtitle, and kind labels", () => {
    expect(previewOverlayTitle(undefined, { canceling: false, key: "manifest.json" })).toBe(
      "manifest.json",
    );
    expect(previewOverlayTitle(previewResult({ title: "chart.png" }), undefined)).toBe("chart.png");
    expect(previewOverlaySubtitle(previewResult({ bytesFetched: 2048, text: "ok ok" }))).toBe(
      "Text preview · 2.00 KiB read",
    );
    expect(formatPreviewKind(previewResult({ kind: "error", text: undefined }))).toBe(
      "Preview error",
    );
  });

  it("keeps unsafe image data URLs out of image mode", () => {
    expect(isSafeImagePreviewDataUrl("data:image/svg+xml;base64,PHN2Zy8+")).toBe(false);
    expect(
      formatPreviewKind(
        previewResult({
          dataUrl: "data:image/svg+xml;base64,PHN2Zy8+",
          kind: "image",
          text: undefined,
        }),
      ),
    ).toBe("Preview");
  });
});
