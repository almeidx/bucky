import type { useObjectDeleteActions } from "../../components/browser/object-actions/delete/useObjectDeleteActions.js";
import type { ObjectRenameActionsOptions } from "../../components/browser/object-actions/rename/objectRenameActionTypes.js";
import { getDialogState } from "../../state/dialogStore.js";
import type { AppObjectOperationActionsOptions } from "./appObjectOperationActionTypes.js";

type ObjectDeleteActionsOptions = Parameters<typeof useObjectDeleteActions>[0];

export function buildOperationDeleteOptions({
  api,
  contextMenuActions,
  focusActions,
  objectDetailsActions,
  setters,
  snapshotActions,
  state,
}: AppObjectOperationActionsOptions): ObjectDeleteActionsOptions {
  return {
    activeTab: state.activeTab,
    api,
    inspector: state.inspector,
    latestDialog: getDialogState,
    page: state.page,
    selectedRows: state.selectedRows,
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
  state,
}: AppObjectOperationActionsOptions): ObjectRenameActionsOptions {
  return {
    activeTab: state.activeTab,
    api,
    focusActions,
    latestDialog: getDialogState,
    page: state.page,
    selectedRows: state.selectedRows,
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
