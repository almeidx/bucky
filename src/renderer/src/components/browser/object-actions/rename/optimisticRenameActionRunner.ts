import type { RenameDialogState } from "../../../../state/dialogStore.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import type {
  OptimisticRenameActions,
  OptimisticRenameActionsOptions,
} from "./optimisticRenameActionTypes.js";
import { RENAME_QUEUED_STATUS } from "./optimisticRenameStatusMessages.js";

export function createOptimisticRenameActionRunner({
  closeContextMenu,
  latestActiveTab,
  setObjectPage,
}: OptimisticRenameActionsOptions): OptimisticRenameActions {
  async function applyOptimisticSingleObjectRename(renameDialog: RenameDialogState): Promise<void> {
    const tab = latestActiveTab();
    if (!tab || !isActiveDialogSource(tab, renameDialog.source)) {
      return;
    }
    setObjectPage((current) => ({ ...current, status: RENAME_QUEUED_STATUS }));
    closeContextMenu();
  }

  return { applyOptimisticSingleObjectRename };
}
