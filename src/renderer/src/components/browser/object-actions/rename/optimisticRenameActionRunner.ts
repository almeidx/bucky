import { escapeKeyForDisplay } from "../../../../../../shared/modelObjectRows.js";
import type { HeadObjectDetails, ObjectRow, RenamePlan } from "../../../../../../shared/types.js";
import type { RenameDialogState } from "../../../../state/dialogStore.js";
import type { ObjectDetailsUpdater } from "../../../../state/objectDetailsStore.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import type {
  OptimisticRenameActions,
  OptimisticRenameActionsOptions,
} from "./optimisticRenameActionTypes.js";
import { RENAME_QUEUED_STATUS } from "./optimisticRenameStatusMessages.js";
import type { OptimisticRenameTarget } from "./optimisticRenameTargetState.js";
export type {
  OptimisticRenameActions,
  OptimisticRenameActionsOptions,
  OptimisticRenameApi,
} from "./optimisticRenameActionTypes.js";

export function createOptimisticRenameActionRunner({
  closeContextMenu,
  latestActiveTab,
  setObjectPage,
}: OptimisticRenameActionsOptions): OptimisticRenameActions {
  async function applyOptimisticSingleObjectRename(
    renameDialog: RenameDialogState,
    _row: ObjectRow,
    _plan: RenamePlan,
  ): Promise<void> {
    const tab = latestActiveTab();
    if (!tab || !isActiveDialogSource(tab, renameDialog.source)) {
      return;
    }
    setObjectPage((current) => ({ ...current, status: RENAME_QUEUED_STATUS }));
    closeContextMenu();
  }

  return { applyOptimisticSingleObjectRename };
}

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

export function optimisticRenameInspectorDetails(
  current: HeadObjectDetails | undefined,
  sourceKey: string,
  destinationKey: string,
  bucket: string,
): HeadObjectDetails | undefined {
  return current?.key === sourceKey
    ? {
        ...current,
        key: destinationKey,
        escapedKey: escapeKeyForDisplay(destinationKey),
        s3Uri: `s3://${bucket}/${destinationKey}`,
      }
    : current;
}
