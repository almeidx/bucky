import type { HeadObjectDetails, ObjectRow } from "../../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../../state/objectDetailsStore.js";
import { optimisticRenameInspectorDetails } from "./optimisticRenameInspectorState.js";
import type { OptimisticRenameTarget } from "./optimisticRenameTargetState.js";

interface OptimisticRenameRetargetEffectsOptions {
  renamePreviewKey(sourceKey: string, destinationKey: string): void;
  row: ObjectRow;
  setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void;
  sourceBucket: string;
  target: OptimisticRenameTarget;
}

export function applyOptimisticRenameRetargetEffects({
  renamePreviewKey,
  row,
  setInspector,
  sourceBucket,
  target,
}: OptimisticRenameRetargetEffectsOptions): void {
  setInspector((current) =>
    optimisticRenameInspectorDetails(current, row.key, target.destinationKey, sourceBucket),
  );
  renamePreviewKey(row.key, target.destinationKey);
}
