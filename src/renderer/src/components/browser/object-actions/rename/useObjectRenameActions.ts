import {
  type BrowseTabState,
  type ObjectRow,
  type RemoteCopyMode,
} from "../../../../../../shared/types.js";
import { type DialogSource } from "../../../../state/dialogSources.js";
import { type DialogStateUpdater } from "../../../../state/dialogStore.js";
import { dialogSourceFromTab } from "../../../../utils/appHelpers.js";
import { createObjectRenameActionRunner } from "./objectRenameActionRunner.js";
import {
  type ObjectRenameActions,
  type ObjectRenameActionsOptions,
} from "./objectRenameActionTypes.js";
import {
  buildObjectRenameDialogState,
  type RenameDialogOpenMode,
} from "./objectRenameDialogState.js";
import { useOptimisticRenameActions } from "./useOptimisticRenameActions.js";
export type {
  FocusUpdater,
  ObjectRenameActions,
  ObjectRenameActionsOptions,
} from "./objectRenameActionTypes.js";
export type { RenameDialogOpenMode } from "./objectRenameDialogState.js";

export function useObjectRenameActions({
  activeTab,
  api,
  dialog,
  focusActions,
  page,
  selectedRows,
  applySnapshot,
  closeContextMenu,
  latestActiveTab,
  latestSnapshot,
  renamePreviewKey,
  setDialog,
  setInspector,
  setObjectPage,
}: ObjectRenameActionsOptions): ObjectRenameActions {
  const { applyOptimisticSingleObjectRename } = useOptimisticRenameActions({
    api,
    closeContextMenu,
    focusActions,
    page,
    applySnapshot,
    latestActiveTab,
    latestSnapshot,
    renamePreviewKey,
    setInspector,
    setObjectPage,
  });
  const { openRenameDialog } = useObjectRenameDialogActions({
    activeTab,
    selectedRows,
    setDialog,
  });
  const { confirmRename } = createObjectRenameActionRunner({
    api,
    dialog,
    applyOptimisticSingleObjectRename,
    latestActiveTab,
    setDialog,
    setObjectPage,
  });

  return { confirmRename, openRenameDialog };
}

interface ObjectRenameDialogActionsOptions {
  activeTab?: BrowseTabState;
  selectedRows: ObjectRow[];
  setDialog(update: DialogStateUpdater): void;
}

export interface ObjectRenameDialogActions {
  openRenameDialog(
    rows?: ObjectRow[],
    source?: DialogSource,
    operation?: RemoteCopyMode,
    mode?: RenameDialogOpenMode,
  ): void;
}

export function useObjectRenameDialogActions({
  activeTab,
  selectedRows,
  setDialog,
}: ObjectRenameDialogActionsOptions): ObjectRenameDialogActions {
  function openRenameDialog(
    rows = selectedRows,
    source = dialogSourceFromTab(activeTab),
    operation: RemoteCopyMode = "move",
    mode: RenameDialogOpenMode = "move-dialog",
  ): void {
    const dialog = buildObjectRenameDialogState({ mode, operation, rows, source });
    if (!dialog) {
      return;
    }
    setDialog(dialog);
  }

  return { openRenameDialog };
}
