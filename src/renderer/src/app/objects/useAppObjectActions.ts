import { matchingInspectorDetails } from "../../components/browser/details/inspectorSelectionModel.js";
import {
  type InspectorPanelActionsOptions,
  useInspectorPanelActions,
} from "../../components/browser/details/useInspectorPanelActions.js";
import { getInspectorDetails } from "../../state/objectDetailsStore.js";
import { getActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import { getObjectDetailsRequest } from "../../state/requestLifecycleStore.js";
import type { AppObjectActions, AppObjectActionsOptions } from "./appObjectActionTypes.js";
import type { AppObjectOperationActions } from "./appObjectOperationActionTypes.js";
import { useAppObjectOperationActions } from "./useAppObjectOperationActions.js";

export function useAppObjectActions(options: AppObjectActionsOptions): AppObjectActions {
  const { api, contextMenuActions, focusActions, objectDetailsActions, setters, snapshotActions } =
    options;
  const operationActions = useAppObjectOperationActions({
    api,
    contextMenuActions,
    focusActions,
    objectDetailsActions,
    setters,
    snapshotActions,
  });
  const inspectorPanelActions = useInspectorPanelActions(
    buildObjectInspectorPanelActionsOptions(options, operationActions),
  );

  return {
    inspectorPanelActions,
    ...operationActions,
  };
}

export function buildObjectInspectorPanelActionsOptions(
  { clipboardActions, objectDetailsActions, requestDownload }: AppObjectActionsOptions,
  {
    calculateFolderSize,
    openRenameDialog,
    requestDelete,
  }: Pick<AppObjectOperationActions, "calculateFolderSize" | "openRenameDialog" | "requestDelete">,
): InspectorPanelActionsOptions {
  return {
    // Read when the inspector action fires: which object the inspector is
    // showing is a question about now, not about the last render.
    inspector: () => {
      const { activeTab, selectedRows } = getActiveObjectSelection();
      return matchingInspectorDetails(
        activeTab,
        selectedRows,
        getInspectorDetails(),
        getObjectDetailsRequest(),
      );
    },
    calculateFolderSize,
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
