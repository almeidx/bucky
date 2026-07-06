import type { AppInteractionEffectsOptions } from "../effects/appInteractionEffectTypes.js";
import type { AppControllerSurfaceActionsOptions } from "./appControllerSurfaceActionTypes.js";

type SurfaceObjectInteractionActions = Pick<
  AppInteractionEffectsOptions,
  "objectActions" | "previewActions"
>;

export function buildSurfaceObjectInteractionActions({
  browserActions,
  clipboardActions,
  objectActions,
  transferActions,
}: AppControllerSurfaceActionsOptions): SurfaceObjectInteractionActions {
  const {
    objectDetailsActions: {
      closePreviewOverlay,
      openMetadataDialog,
      openPresignDialog,
      openTagsDialog,
      previewObject,
    },
  } = browserActions;
  const { openRenameDialog, requestDelete } = objectActions;
  const { requestDownload, requestUpload } = transferActions;

  return {
    objectActions: {
      copySelection: clipboardActions.copySelection,
      openMetadataDialog,
      openPresignDialog,
      openRenameDialog,
      openTagsDialog,
      previewObject,
      requestDelete,
      requestDownload,
      requestUpload,
    },
    previewActions: {
      closePreviewOverlay,
    },
  };
}
