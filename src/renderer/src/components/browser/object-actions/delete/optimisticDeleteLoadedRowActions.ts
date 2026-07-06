import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import type { FocusUpdater } from "./optimisticDeleteActionTypes.js";
import { optimisticDeleteObjectPage, type OptimisticDeletePlan } from "./optimisticDeleteState.js";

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
