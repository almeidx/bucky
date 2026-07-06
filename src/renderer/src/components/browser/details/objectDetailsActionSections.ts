import type { ObjectDetailDialogActions } from "./objectDetailDialogActionRunner.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";
import type { PreviewActions } from "../preview/usePreviewActions.js";
import type { ObjectDetailsActions } from "./objectDetailsActionTypes.js";
import type { ObjectDetailsInspectorActions } from "./objectDetailsInspectorActions.js";

interface ObjectDetailsActionSectionsOptions {
  dialogActions: ObjectDetailDialogActions;
  inspectorActions: ObjectDetailsInspectorActions;
  loadObjectDetailsForLocation: LoadObjectDetailsForLocation;
  previewActions: PreviewActions;
}

export function buildObjectDetailsActions({
  dialogActions,
  inspectorActions,
  loadObjectDetailsForLocation,
  previewActions,
}: ObjectDetailsActionSectionsOptions): ObjectDetailsActions {
  return {
    cancelPreview: previewActions.cancelPreview,
    clearDeletedPreviewState: previewActions.clearDeletedPreviewState,
    closePreviewOverlay: previewActions.closePreviewOverlay,
    loadInspector: inspectorActions.loadInspector,
    loadObjectDetailsForLocation,
    openMetadataDialog: dialogActions.openMetadataDialog,
    openPresignDialog: dialogActions.openPresignDialog,
    openTagsDialog: dialogActions.openTagsDialog,
    previewObject: previewActions.previewObject,
    renamePreviewKey: previewActions.renamePreviewKey,
  };
}
