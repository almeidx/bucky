import { matchingInspectorDetails } from "../../components/browser/details/inspectorSelectionModel.js";
import {
  type InspectorPanelActionsOptions,
  useInspectorPanelActions,
} from "../../components/browser/details/useInspectorPanelActions.js";
import { useDialogState } from "../../state/dialogStore.js";
import { getInspectorDetails, useInspectorDetails } from "../../state/objectDetailsStore.js";
import { useObjectPageState } from "../../state/objectPageStore.js";
import {
  getActiveObjectSelection,
  useActiveObjectSelection,
} from "../../state/objectSelectionStoreSelectors.js";
import { getObjectDetailsRequest } from "../../state/requestLifecycleStore.js";
import type { AppObjectActions, AppObjectActionsOptions } from "./appObjectActionTypes.js";
import type { AppObjectOperationActions } from "./appObjectOperationActionTypes.js";
import { useAppObjectOperationActions } from "./useAppObjectOperationActions.js";

export function useAppObjectActions(options: AppObjectActionsOptions): AppObjectActions {
  const { api, contextMenuActions, focusActions, objectDetailsActions, setters, snapshotActions } =
    options;
  const dialog = useDialogState();
  const inspector = useInspectorDetails();
  const page = useObjectPageState();
  const { activeTab, selectedRows } = useActiveObjectSelection();
  const operationState = { activeTab, dialog, inspector, page, selectedRows };
  const operationActions = useAppObjectOperationActions({
    api,
    contextMenuActions,
    focusActions,
    objectDetailsActions,
    setters,
    snapshotActions,
    state: operationState,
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
    openRenameDialog,
    requestDelete,
  }: Pick<AppObjectOperationActions, "openRenameDialog" | "requestDelete">,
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
