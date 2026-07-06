import { isActiveDialogSource } from "../../../../utils/appHelpers.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type {
  OptimisticDeleteActions,
  OptimisticDeleteActionsOptions,
} from "./optimisticDeleteActionTypes.js";
import { applyOptimisticDeleteDetailCleanup } from "./optimisticDeleteDetailCleanupActions.js";
import { applyOptimisticDeleteLoadedRowActions } from "./optimisticDeleteLoadedRowActions.js";
import { persistOptimisticDeleteSelection } from "./optimisticDeleteSelectionPersistence.js";
import { buildOptimisticDeletePlan } from "./optimisticDeleteState.js";

export type {
  OptimisticDeleteActions,
  OptimisticDeleteActionsOptions,
  OptimisticDeleteApi,
} from "./optimisticDeleteActionTypes.js";

export function createOptimisticDeleteActionRunner({
  api,
  applySnapshot,
  clearDeletedPreviewState,
  closeContextMenus,
  focusActions,
  latestActiveTab,
  latestSnapshot,
  page,
  setInspector,
  setObjectPage,
}: OptimisticDeleteActionsOptions): OptimisticDeleteActions {
  async function applyOptimisticDelete(
    source: DialogSource,
    keys: string[],
    prefixes: string[],
  ): Promise<void> {
    const tab = latestActiveTab();
    if (!tab || !isActiveDialogSource(tab, source)) {
      return;
    }
    const deletePlan = buildOptimisticDeletePlan(tab, page.rows, keys, prefixes);

    applyOptimisticDeleteLoadedRowActions({
      closeContextMenus,
      deletePlan,
      focusActions,
      prefixes,
      setObjectPage,
    });
    applyOptimisticDeleteDetailCleanup({
      clearDeletedPreviewState,
      deletePlan,
      prefixes,
      setInspector,
    });
    if (!deletePlan.selectionPatch) {
      return;
    }
    await persistOptimisticDeleteSelection({
      api,
      applySnapshot,
      latestActiveTab,
      latestSnapshot,
      selectionPatch: deletePlan.selectionPatch,
      setObjectPage,
      source,
      tab,
    });
  }

  return { applyOptimisticDelete };
}
