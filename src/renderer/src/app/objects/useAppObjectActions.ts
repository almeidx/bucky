import {
  type BrowseTabState,
  type HeadObjectDetails,
  type ObjectRow,
} from "../../../../shared/types.js";
import { matchingInspectorDetails } from "../../components/browser/details/inspectorSelectionModel.js";
import {
  type InspectorPanelActionsOptions,
  useInspectorPanelActions,
} from "../../components/browser/details/useInspectorPanelActions.js";
import { useDialogState } from "../../state/dialogStore.js";
import { useInspectorDetails } from "../../state/objectDetailsStore.js";
import { useObjectPageState } from "../../state/objectPageStore.js";
import { useActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import {
  type ObjectDetailsRequestState,
  useObjectDetailsRequest,
} from "../../state/requestLifecycleStore.js";
import { type AppObjectActions, type AppObjectActionsOptions } from "./appObjectActionTypes.js";
import { type AppObjectOperationActions } from "./appObjectOperationActionTypes.js";
import { useAppObjectOperationActions } from "./useAppObjectOperationActions.js";
export type { AppObjectActions, AppObjectActionsOptions } from "./appObjectActionTypes.js";

export function useAppObjectActions(options: AppObjectActionsOptions): AppObjectActions {
  const { api, contextMenuActions, focusActions, objectDetailsActions, setters, snapshotActions } =
    options;
  const dialog = useDialogState();
  const inspector = useInspectorDetails();
  const page = useObjectPageState();
  const objectDetailsRequest = useObjectDetailsRequest();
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
    buildObjectInspectorPanelActionsOptions(
      options,
      operationActions,
      activeTab,
      selectedRows,
      inspector,
      objectDetailsRequest,
    ),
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
