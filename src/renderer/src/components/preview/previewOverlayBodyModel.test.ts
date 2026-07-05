import { describe, expect, it } from "vitest";
import { buildPreviewOverlayBodyModel } from "./previewOverlayBodyModel.js";
import { previewResult } from "./previewOverlayModelTestFixtures.js";

describe("previewOverlayBodyModel", () => {
  it("builds body modes for loading, safe images, text, and fallback messages", () => {
    expect(buildPreviewOverlayBodyModel(undefined)).toEqual({
      kind: "loading",
      message: "Loading preview",
    });
    expect(
      buildPreviewOverlayBodyModel(
        previewResult({
          dataUrl: "data:image/png;base64,aGVsbG8=",
          kind: "image",
          title: "chart.png",
        }),
      ),
    ).toEqual({
      alt: "chart.png",
      dataUrl: "data:image/png;base64,aGVsbG8=",
      kind: "image",
    });
    expect(buildPreviewOverlayBodyModel(previewResult({ text: "hello" }))).toEqual({
      kind: "text",
      text: "hello",
    });
    expect(
      buildPreviewOverlayBodyModel(previewResult({ kind: "unsupported", text: undefined })),
    ).toEqual({
      downloadAriaLabel: "Download object",
      downloadLabel: "Download",
      kind: "message",
      message: "Preview unavailable.",
    });
  });
});
