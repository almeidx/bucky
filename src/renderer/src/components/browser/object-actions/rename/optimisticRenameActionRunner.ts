import type { ObjectRow, RenamePlan } from "../../../../../../shared/types.js";
import { isActiveDialogSource } from "../../../../utils/appHelpers.js";
import type { RenameDialogState } from "../../../../state/dialogStore.js";
import type {
  OptimisticRenameActions,
  OptimisticRenameActionsOptions,
} from "./optimisticRenameActionTypes.js";
import { applyOptimisticRenameLoadedRowActions } from "./optimisticRenameLoadedRowActions.js";
import { applyOptimisticRenameRetargetEffects } from "./optimisticRenameRetargetEffects.js";
import { persistOptimisticRenameSelection } from "./optimisticRenameSelectionPersistence.js";
import { optimisticRenameSelectionPatch } from "./optimisticRenameSelectionState.js";
import { optimisticRenameTarget } from "./optimisticRenameTargetState.js";

export type {
  OptimisticRenameActions,
  OptimisticRenameActionsOptions,
  OptimisticRenameApi,
} from "./optimisticRenameActionTypes.js";

export function createOptimisticRenameActionRunner({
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
}: OptimisticRenameActionsOptions): OptimisticRenameActions {
  async function applyOptimisticSingleObjectRename(
    renameDialog: RenameDialogState,
    row: ObjectRow,
    plan: RenamePlan,
  ): Promise<void> {
    const tab = latestActiveTab();
    if (!tab || !isActiveDialogSource(tab, renameDialog.source)) {
      return;
    }
    const target = optimisticRenameTarget(renameDialog, row, plan);
    if (!target) {
      return;
    }
    const rowsBeforeRename = page.rows;
    if (
      !applyOptimisticRenameLoadedRowActions({
        closeContextMenu,
        focusActions,
        page,
        remoteConflictPolicy: renameDialog.remoteConflictPolicy,
        setObjectPage,
        sourceBucket: renameDialog.source.bucket,
        target,
      })
    ) {
      return;
    }
    const selectionPatch = optimisticRenameSelectionPatch(tab, rowsBeforeRename, target);
    if (
      selectionPatch &&
      !(await persistOptimisticRenameSelection({
        api,
        applySnapshot,
        latestActiveTab,
        latestSnapshot,
        renameDialog,
        selectionPatch,
        setObjectPage,
        tab,
      }))
    ) {
      return;
    }
    applyOptimisticRenameRetargetEffects({
      renamePreviewKey,
      row,
      setInspector,
      sourceBucket: renameDialog.source.bucket,
      target,
    });
  }

  return { applyOptimisticSingleObjectRename };
}
