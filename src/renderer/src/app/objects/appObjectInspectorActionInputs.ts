import type { BrowseTabState, HeadObjectDetails, ObjectRow } from "../../../../shared/types.js";
import type { InspectorPanelActionsOptions } from "../../components/browser/details/useInspectorPanelActions.js";
import { matchingInspectorDetails } from "../../components/browser/details/inspectorSelectionModel.js";
import type { ObjectDetailsRequestState } from "../../state/requestLifecycleStore.js";
import type { AppObjectActionsOptions } from "./appObjectActionTypes.js";
import type { AppObjectOperationActions } from "./appObjectOperationActionTypes.js";

export function buildObjectInspectorPanelActionsOptions(
  { clipboardActions, objectDetailsActions, requestDownload }: AppObjectActionsOptions,
  {
    openRenameDialog,
    requestDelete,
  }: Pick<AppObjectOperationActions, "openRenameDialog" | "requestDelete">,
  activeTab: BrowseTabState | undefined,
  selectedRows: ObjectRow[],
  inspector: HeadObjectDetails | undefined,
  request: ObjectDetailsRequestState | undefined,
): InspectorPanelActionsOptions {
  return {
    inspector: matchingInspectorDetails(activeTab, selectedRows, inspector, request),
    copyBucketName: clipboardActions.copyBucketName,
    copyInspectorRawKey: clipboardActions.copyInspectorRawKey,
    copyInspectorS3Uri: clipboardActions.copyInspectorS3Uri,
    copySelection: clipboardActions.copySelection,
    loadInspector: objectDetailsActions.loadInspector,
    openMetadataDialog: objectDetailsActions.openMetadataDialog,
    openPresignDialog: objectDetailsActions.openPresignDialog,
    openRenameDialog,
    openTagsDialog: objectDetailsActions.openTagsDialog,
    previewObject: objectDetailsActions.previewObject,
    requestDelete,
    requestDownload,
  };
}
