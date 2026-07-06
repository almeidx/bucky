import type { ObjectRow, RenamePlan } from "../../../../../../shared/types.js";
import type { RenameDialogState } from "../../../../state/dialogStore.js";
import { renamedObjectRow } from "../../../dialogs/renameDialogPreviewState.js";

export interface OptimisticRenameTarget {
  destinationBucket: string;
  destinationKey: string;
  destinationId: string;
  renamedRow: ObjectRow;
  sourceId: string;
}

export function optimisticRenameTarget(
  renameDialog: RenameDialogState,
  row: ObjectRow,
  plan: RenamePlan,
): OptimisticRenameTarget | undefined {
  const item = plan.items[0];
  if (!item) {
    return undefined;
  }
  const destinationBucket = plan.destinationBucket || renameDialog.source.bucket;
  const renamedRow = renamedObjectRow(row, item.destinationKey, renameDialog.source.prefix);
  return {
    destinationBucket,
    destinationKey: item.destinationKey,
    destinationId: renamedRow.id,
    renamedRow,
    sourceId: row.id,
  };
}
