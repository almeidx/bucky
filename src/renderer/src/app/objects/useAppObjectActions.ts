import { useInspectorPanelActions } from "../../components/browser/details/useInspectorPanelActions.js";
import { useDialogState } from "../../state/dialogStore.js";
import { useInspectorDetails } from "../../state/objectDetailsStore.js";
import { useObjectPageState } from "../../state/objectPageStore.js";
import { useActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import { useObjectDetailsRequest } from "../../state/requestLifecycleStore.js";
import type { AppObjectActions, AppObjectActionsOptions } from "./appObjectActionTypes.js";
import { buildObjectInspectorPanelActionsOptions } from "./appObjectInspectorActionInputs.js";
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
