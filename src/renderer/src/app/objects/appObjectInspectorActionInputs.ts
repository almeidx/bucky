import type { HeadObjectDetails } from "../../../../shared/types.js";
import type { InspectorPanelActionsOptions } from "../../components/browser/details/useInspectorPanelActions.js";
import type { AppObjectActionsOptions } from "./appObjectActionTypes.js";
import type { AppObjectOperationActions } from "./appObjectOperationActionTypes.js";

export function buildObjectInspectorPanelActionsOptions(
  { clipboardActions, objectDetailsActions, requestDownload }: AppObjectActionsOptions,
  {
    openRenameDialog,
    requestDelete,
  }: Pick<AppObjectOperationActions, "openRenameDialog" | "requestDelete">,
  inspector: HeadObjectDetails | undefined,
): InspectorPanelActionsOptions {
  return {
    inspector,
    copyBucketName: clipboardActions.copyBucketName,
    copyInspectorRawKey: clipboardActions.copyInspectorRawKey,
    copyInspectorS3Uri: clipboardActions.copyInspectorS3Uri,
    copySelection: clipboardActions.copySelection,
    openMetadataDialog: objectDetailsActions.openMetadataDialog,
    openPresignDialog: objectDetailsActions.openPresignDialog,
    openRenameDialog,
    openTagsDialog: objectDetailsActions.openTagsDialog,
    previewObject: objectDetailsActions.previewObject,
    requestDelete,
    requestDownload,
  };
}
