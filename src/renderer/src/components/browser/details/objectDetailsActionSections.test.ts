import { describe, expect, it, vi } from "vitest";
import type { ObjectDetailDialogActions } from "./useObjectDetailDialogActions.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";
import type { PreviewActions } from "../preview/usePreviewActions.js";
import { buildObjectDetailsActions } from "./objectDetailsActionSections.js";
import type { ObjectDetailsActions } from "./objectDetailsActionTypes.js";
import type { ObjectDetailsInspectorActions } from "./objectDetailsInspectorActions.js";

describe("objectDetailsActionSections", () => {
  it("projects object-detail actions without wrapping stable action references", () => {
    const dialogActions = testDialogActions();
    const inspectorActions = testInspectorActions();
    const loadObjectDetailsForLocation = vi.fn<LoadObjectDetailsForLocation>();
    const previewActions = testPreviewActions();

    const actions: ObjectDetailsActions = buildObjectDetailsActions({
      dialogActions,
      inspectorActions,
      loadObjectDetailsForLocation,
      previewActions,
    });

    expect(Object.keys(actions)).toEqual([
      "cancelPreview",
      "clearDeletedPreviewState",
      "closePreviewOverlay",
      "loadInspector",
      "loadObjectDetailsForLocation",
      "openMetadataDialog",
      "openPresignDialog",
      "openTagsDialog",
      "previewObject",
      "renamePreviewKey",
    ]);
    expect(actions.cancelPreview).toBe(previewActions.cancelPreview);
    expect(actions.clearDeletedPreviewState).toBe(previewActions.clearDeletedPreviewState);
    expect(actions.closePreviewOverlay).toBe(previewActions.closePreviewOverlay);
    expect(actions.loadInspector).toBe(inspectorActions.loadInspector);
    expect(actions.loadObjectDetailsForLocation).toBe(loadObjectDetailsForLocation);
    expect(actions.openMetadataDialog).toBe(dialogActions.openMetadataDialog);
    expect(actions.openPresignDialog).toBe(dialogActions.openPresignDialog);
    expect(actions.openTagsDialog).toBe(dialogActions.openTagsDialog);
    expect(actions.previewObject).toBe(previewActions.previewObject);
    expect(actions.renamePreviewKey).toBe(previewActions.renamePreviewKey);
  });
});

function testDialogActions(): ObjectDetailDialogActions {
  return {
    openMetadataDialog: vi.fn<ObjectDetailDialogActions["openMetadataDialog"]>(),
    openPresignDialog: vi.fn<ObjectDetailDialogActions["openPresignDialog"]>(),
    openTagsDialog: vi.fn<ObjectDetailDialogActions["openTagsDialog"]>(),
  };
}

function testInspectorActions(): ObjectDetailsInspectorActions {
  return {
    loadInspector: vi.fn<ObjectDetailsInspectorActions["loadInspector"]>(),
  };
}

function testPreviewActions(): PreviewActions {
  return {
    cancelPreview: vi.fn<PreviewActions["cancelPreview"]>(),
    clearDeletedPreviewState: vi.fn<PreviewActions["clearDeletedPreviewState"]>(),
    closePreviewOverlay: vi.fn<PreviewActions["closePreviewOverlay"]>(),
    previewObject: vi.fn<PreviewActions["previewObject"]>(),
    renamePreviewKey: vi.fn<PreviewActions["renamePreviewKey"]>(),
  };
}
