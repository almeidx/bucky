import type { ObjectRow, RemoteCopyMode } from "../../../../../../shared/types.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { DialogStateUpdater } from "../../../../state/dialogStore.js";
import { dialogSourceFromTab } from "../../../../state/dialogSourceFactories.js";
import type { ActiveObjectSelection } from "../../../../state/objectSelectionStoreSelectors.js";
import { createObjectRenameActionRunner } from "./objectRenameActionRunner.js";
import type { ObjectRenameActions, ObjectRenameActionsOptions } from "./objectRenameActionTypes.js";
import {
  buildObjectRenameDialogState,
  type RenameDialogOpenMode,
} from "./objectRenameDialogState.js";
import { useOptimisticRenameActions } from "./useOptimisticRenameActions.js";

export function useObjectRenameActions({
  api,
  latestDialog,
  latestSelection,
  closeContextMenu,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: ObjectRenameActionsOptions): ObjectRenameActions {
  const { applyOptimisticSingleObjectRename } = useOptimisticRenameActions({
    closeContextMenu,
    latestActiveTab,
    setObjectPage,
  });
  const { openRenameDialog } = useObjectRenameDialogActions({
    latestSelection,
    setDialog,
  });
  const { confirmRename } = createObjectRenameActionRunner({
    api,
    latestDialog,
    applyOptimisticSingleObjectRename,
    latestActiveTab,
    setDialog,
    setObjectPage,
  });

  return { confirmRename, openRenameDialog };
}

interface ObjectRenameDialogActionsOptions {
  latestSelection(): ActiveObjectSelection;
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

function useObjectRenameDialogActions({
  latestSelection,
  setDialog,
}: ObjectRenameDialogActionsOptions): ObjectRenameDialogActions {
  function openRenameDialog(
    rows?: ObjectRow[],
    source?: DialogSource,
    operation: RemoteCopyMode = "move",
    mode: RenameDialogOpenMode = "move-dialog",
  ): void {
    const selection = latestSelection();
    const dialog = buildObjectRenameDialogState({
      mode,
      operation,
      rows: rows ?? selection.selectedRows,
      source: source ?? dialogSourceFromTab(selection.activeTab),
    });
    if (!dialog) {
      return;
    }
    setDialog(dialog);
  }

  return { openRenameDialog };
}
