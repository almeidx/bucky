import type {
  DialogState,
  DialogStateUpdater,
  RenameDialogState,
} from "../../state/dialogStore.js";
import { isSameDialogSource } from "../../state/dialogSourceComparisons.js";
import { areObjectRowsEqual } from "../../state/dialogValueComparisons.js";
import type { RenameDialogFormField, RenameDialogFormValues } from "./useRenameDialogForm.js";

export function updateRenameDialogField<K extends RenameDialogFormField>(
  setDialog: (update: DialogStateUpdater) => void,
  dialog: RenameDialogState,
  field: K,
  value: RenameDialogFormValues[K],
): void {
  setDialog((current) =>
    isSameRenameDialogScope(current, dialog)
      ? renameDialogWithFieldValue(current, field, value)
      : current,
  );
}

export function renameDialogWithFieldValue<K extends RenameDialogFormField>(
  dialog: RenameDialogState,
  field: K,
  value: RenameDialogFormValues[K],
): RenameDialogState {
  if (field === "singleObjectName" && dialog.singleObjectName === undefined) {
    return dialog;
  }
  const { requestRevision: _requestRevision, ...rest } = dialog;
  return { ...rest, [field]: value, error: undefined };
}

export function isSameRenameDialogScope(
  current: DialogState,
  expected: RenameDialogState,
): current is RenameDialogState {
  return (
    current.kind === "rename" &&
    current.attemptId === expected.attemptId &&
    isSameDialogSource(current.source, expected.source) &&
    areObjectRowsEqual(current.rows, expected.rows) &&
    current.operation === expected.operation &&
    current.typedTarget === expected.typedTarget &&
    current.typedValue === expected.typedValue
  );
}
