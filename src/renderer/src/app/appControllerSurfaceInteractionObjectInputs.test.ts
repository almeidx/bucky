import { describe, expect, it } from "vitest";
import { buildSurfaceInteractionEffectsOptions } from "./appControllerSurfaceActionInputs.js";
import { surfaceOptions } from "./appControllerSurfaceActionInputsTestHelpers.js";

describe("app controller surface interaction object input builder", () => {
  it("builds interaction-effect object and preview inputs from domain action groups", () => {
    const options = surfaceOptions();

    const input = buildSurfaceInteractionEffectsOptions(options);

    expect(Object.keys(input.objectActions).sort()).toEqual([
      "copySelection",
      "openMetadataDialog",
      "openPresignDialog",
      "openRenameDialog",
      "openTagsDialog",
      "previewObject",
      "requestDelete",
      "requestDownload",
      "requestUpload",
    ]);
    expect(input.objectActions.copySelection).toBe(options.clipboardActions.copySelection);
    expect(input.objectActions.openMetadataDialog).toBe(
      options.browserActions.objectDetailsActions.openMetadataDialog,
    );
    expect(input.objectActions.openPresignDialog).toBe(
      options.browserActions.objectDetailsActions.openPresignDialog,
    );
    expect(input.objectActions.openRenameDialog).toBe(options.objectActions.openRenameDialog);
    expect(input.objectActions.openTagsDialog).toBe(
      options.browserActions.objectDetailsActions.openTagsDialog,
    );
    expect(input.objectActions.previewObject).toBe(
      options.browserActions.objectDetailsActions.previewObject,
    );
    expect(input.objectActions.requestDelete).toBe(options.objectActions.requestDelete);
    expect(input.objectActions.requestDownload).toBe(options.transferActions.requestDownload);
    expect(input.objectActions.requestUpload).toBe(options.transferActions.requestUpload);
    expect(Object.keys(input.previewActions)).toEqual(["closePreviewOverlay"]);
    expect(input.previewActions.closePreviewOverlay).toBe(
      options.browserActions.objectDetailsActions.closePreviewOverlay,
    );
  });
});
