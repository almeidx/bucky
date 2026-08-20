import type { useObjectDeleteActions } from "../../components/browser/object-actions/delete/useObjectDeleteActions.js";
import type { ObjectRenameActionsOptions } from "../../components/browser/object-actions/rename/objectRenameActionTypes.js";
import { getDialogState } from "../../state/dialogStore.js";
import { getInspectorDetails } from "../../state/objectDetailsStore.js";
import { getObjectPage } from "../../state/objectPageStore.js";
import { getActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import type { AppObjectOperationActionsOptions } from "./appObjectOperationActionTypes.js";

type ObjectDeleteActionsOptions = Parameters<typeof useObjectDeleteActions>[0];

export function buildOperationDeleteOptions({
  api,
  contextMenuActions,
  focusActions,
  objectDetailsActions,
  setters,
  snapshotActions,
}: AppObjectOperationActionsOptions): ObjectDeleteActionsOptions {
  return {
    api,
    latestDialog: getDialogState,
    latestInspector: getInspectorDetails,
    latestPage: getObjectPage,
    latestSelection: getActiveObjectSelection,
    applySnapshot: snapshotActions.applySnapshot,
    clearDeletedPreviewState: objectDetailsActions.clearDeletedPreviewState,
    closeContextMenus: contextMenuActions.closeContextMenus,
    focusActions,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestSnapshot: snapshotActions.latestSnapshot,
    setDialog: setters.setDialog,
    setInspector: setters.setInspector,
    setObjectPage: setters.setObjectPage,
  };
}

export function buildOperationRenameOptions({
  api,
  contextMenuActions,
  focusActions,
  objectDetailsActions,
  setters,
  snapshotActions,
}: AppObjectOperationActionsOptions): ObjectRenameActionsOptions {
  return {
    api,
    focusActions,
    latestDialog: getDialogState,
    latestPage: getObjectPage,
    latestSelection: getActiveObjectSelection,
    applySnapshot: snapshotActions.applySnapshot,
    closeContextMenu: contextMenuActions.closeContextMenu,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestSnapshot: snapshotActions.latestSnapshot,
    renamePreviewKey: objectDetailsActions.renamePreviewKey,
    setDialog: setters.setDialog,
    setInspector: setters.setInspector,
    setObjectPage: setters.setObjectPage,
  };
}
