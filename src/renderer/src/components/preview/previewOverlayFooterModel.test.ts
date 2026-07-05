import { describe, expect, it } from "vitest";
import { buildPreviewOverlayFooterModel } from "./previewOverlayFooterModel.js";

describe("previewOverlayFooterModel", () => {
  it("builds footer cancel and close button state", () => {
    expect(buildPreviewOverlayFooterModel(undefined)).toEqual({
      cancelButton: undefined,
      closeButton: { ariaLabel: "Close preview", label: "Close" },
    });
    expect(buildPreviewOverlayFooterModel({ canceling: true, key: "manifest.json" })).toEqual({
      cancelButton: {
        ariaLabel: "Cancel preview",
        disabled: true,
        label: "Canceling",
      },
      closeButton: { ariaLabel: "Close preview", label: "Close" },
    });
  });
});
