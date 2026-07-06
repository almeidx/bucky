import type { HeadObjectDetails } from "../../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../../state/objectDetailsStore.js";
import {
  optimisticDeleteInspectorDetails,
  type OptimisticDeletePlan,
} from "./optimisticDeleteState.js";
import type { ObjectDetailsActions } from "../../details/useObjectDetailsActions.js";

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
