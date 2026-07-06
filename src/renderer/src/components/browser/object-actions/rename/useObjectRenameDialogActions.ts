import type { BrowseTabState, ObjectRow, RemoteCopyMode } from "../../../../../../shared/types.js";
import { dialogSourceFromTab } from "../../../../utils/appHelpers.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { DialogStateUpdater } from "../../../../state/dialogStore.js";
import {
  buildObjectRenameDialogState,
  type RenameDialogOpenMode,
} from "./objectRenameDialogState.js";
export type { RenameDialogOpenMode } from "./objectRenameDialogState.js";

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
