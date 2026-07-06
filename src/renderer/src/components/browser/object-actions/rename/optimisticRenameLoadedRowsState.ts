import type { RemoteConflictPolicy } from "../../../../../../shared/types.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";
import {
  RENAME_DESTINATION_LOADED_STATUS,
  RENAME_QUEUED_STATUS,
  RENAME_UPDATED_LOADED_ROW_STATUS,
} from "./optimisticRenameStatusMessages.js";
import type { OptimisticRenameTarget } from "./optimisticRenameTargetState.js";

export type OptimisticRenameLoadedRowsDecision =
  | { kind: "queued"; status: typeof RENAME_QUEUED_STATUS }
  | { kind: "destination-loaded"; status: typeof RENAME_DESTINATION_LOADED_STATUS }
  | { kind: "replace"; target: OptimisticRenameTarget };

export function optimisticRenameLoadedRowsDecision(
  page: ObjectPageState,
  target: OptimisticRenameTarget,
  remoteConflictPolicy: RemoteConflictPolicy,
): OptimisticRenameLoadedRowsDecision {
  const hasLoadedSource = page.rows.some((currentRow) => currentRow.id === target.sourceId);
  const hasLoadedDestination = page.rows.some(
    (currentRow) => currentRow.id === target.destinationId && currentRow.id !== target.sourceId,
  );

  if (hasLoadedDestination && remoteConflictPolicy !== "overwrite") {
    return { kind: "destination-loaded", status: RENAME_DESTINATION_LOADED_STATUS };
  }

  if (!hasLoadedSource) {
    return { kind: "queued", status: RENAME_QUEUED_STATUS };
  }

  return { kind: "replace", target };
}

export function optimisticRenameObjectPage(
  current: ObjectPageState,
  target: OptimisticRenameTarget,
): ObjectPageState {
  return {
    ...current,
    rows: current.rows.flatMap((currentRow) => {
      if (currentRow.id === target.sourceId) {
        return [target.renamedRow];
      }
      if (currentRow.id === target.destinationId) {
        return [];
      }
      return [currentRow];
    }),
    status: RENAME_UPDATED_LOADED_ROW_STATUS,
  };
}
