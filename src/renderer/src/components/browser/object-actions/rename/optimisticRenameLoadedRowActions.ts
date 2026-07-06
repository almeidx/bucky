import type { RemoteConflictPolicy } from "../../../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import type { FocusUpdater } from "./optimisticRenameActionTypes.js";
import {
  optimisticRenameLoadedRowsDecision,
  optimisticRenameObjectPage,
} from "./optimisticRenameLoadedRowsState.js";
import { RENAME_QUEUED_STATUS } from "./optimisticRenameStatusMessages.js";
import type { OptimisticRenameTarget } from "./optimisticRenameTargetState.js";

interface OptimisticRenameLoadedRowActionsOptions {
  closeContextMenu(): void;
  focusActions: {
    setFocusedRowId(update: FocusUpdater<string>): void;
    setSelectedIndexAnchor(update: FocusUpdater<number>): void;
  };
  page: ObjectPageState;
  remoteConflictPolicy: RemoteConflictPolicy;
  setObjectPage(update: ObjectPageUpdater): void;
  sourceBucket: string;
  target: OptimisticRenameTarget;
}

export function applyOptimisticRenameLoadedRowActions({
  closeContextMenu,
  focusActions,
  page,
  remoteConflictPolicy,
  setObjectPage,
  sourceBucket,
  target,
}: OptimisticRenameLoadedRowActionsOptions): boolean {
  if (target.destinationBucket !== sourceBucket) {
    setObjectPage((current) => ({ ...current, status: RENAME_QUEUED_STATUS }));
    return false;
  }
  const loadedRowsDecision = optimisticRenameLoadedRowsDecision(page, target, remoteConflictPolicy);
  if (loadedRowsDecision.kind !== "replace") {
    setObjectPage((current) => ({ ...current, status: loadedRowsDecision.status }));
    return false;
  }
  setObjectPage((current) => optimisticRenameObjectPage(current, target));
  focusActions.setFocusedRowId((current) =>
    current === target.sourceId ? target.destinationId : current,
  );
  focusActions.setSelectedIndexAnchor(undefined);
  closeContextMenu();
  return true;
}
