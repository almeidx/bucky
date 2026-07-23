import type { AppInteractionEffectsOptions } from "../effects/appInteractionEffectTypes.js";
import type { AppControllerSurfaceActionsOptions } from "./appControllerSurfaceActionTypes.js";

type SurfaceObjectInteractionActions = AppInteractionEffectsOptions["objectActions"];

export function buildSurfaceObjectInteractionActions({
  browserActions,
  clipboardActions,
  objectActions,
  transferActions,
}: AppControllerSurfaceActionsOptions): SurfaceObjectInteractionActions {
  const {
    objectDetailsActions: { openMetadataDialog, openPresignDialog, openTagsDialog, previewObject },
  } = browserActions;
  const { openRenameDialog, requestDelete } = objectActions;
  const { requestDownload, requestUpload } = transferActions;

  return {
    copySelection: clipboardActions.copySelection,
    openMetadataDialog,
    openPresignDialog,
    openRenameDialog,
    openTagsDialog,
    previewObject,
    requestDelete,
    requestDownload,
    requestUpload,
  };
}
