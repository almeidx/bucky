import type { HeadObjectDetails } from "../../../../../../shared/types.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { ObjectDetailsUpdater } from "../../../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import type { ObjectDetailsActions } from "../../details/useObjectDetailsActions.js";
import type {
  FocusUpdater,
  OptimisticDeleteActions,
  OptimisticDeleteActionsOptions,
} from "./optimisticDeleteActionTypes.js";
import { persistOptimisticDeleteSelection } from "./optimisticDeleteSelectionPersistence.js";
import {
  buildOptimisticDeletePlan,
  optimisticDeleteInspectorDetails,
  optimisticDeleteObjectPage,
  type OptimisticDeletePlan,
} from "./optimisticDeleteState.js";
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
  latestPage,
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
    const deletePlan = buildOptimisticDeletePlan(tab, latestPage().rows, keys, prefixes);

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

interface ApplyOptimisticDeleteDetailCleanupOptions {
  clearDeletedPreviewState: ObjectDetailsActions["clearDeletedPreviewState"];
  deletePlan: OptimisticDeletePlan;
  prefixes: readonly string[];
  setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void;
}

export function applyOptimisticDeleteDetailCleanup({
  clearDeletedPreviewState,
  deletePlan,
  prefixes,
  setInspector,
}: ApplyOptimisticDeleteDetailCleanupOptions): void {
  setInspector((current) =>
    optimisticDeleteInspectorDetails(current, deletePlan.deletedKeySet, prefixes),
  );
  clearDeletedPreviewState(deletePlan.deletedKeySet, prefixes);
}

interface ApplyOptimisticDeleteLoadedRowActionsOptions {
  closeContextMenus(): void;
  deletePlan: OptimisticDeletePlan;
  focusActions: {
    setFocusedRowId(update: FocusUpdater<string>): void;
    setSelectedIndexAnchor(update: FocusUpdater<number>): void;
  };
  prefixes: readonly string[];
  setObjectPage(update: ObjectPageUpdater): void;
}

export function applyOptimisticDeleteLoadedRowActions({
  closeContextMenus,
  deletePlan,
  focusActions,
  prefixes,
  setObjectPage,
}: ApplyOptimisticDeleteLoadedRowActionsOptions): void {
  setObjectPage((current) =>
    optimisticDeleteObjectPage(current, deletePlan.deletedKeySet, prefixes),
  );
  focusActions.setFocusedRowId((current) =>
    current && deletePlan.removedRowIds.has(current) ? undefined : current,
  );
  focusActions.setSelectedIndexAnchor(undefined);
  closeContextMenus();
}
