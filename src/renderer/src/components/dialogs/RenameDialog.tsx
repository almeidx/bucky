import type { ReactElement } from "react";
import type { DialogStateUpdater, RenameDialogState } from "../../state/dialogStore.js";
import { BatchRenameDialog } from "./BatchRenameDialog.js";
import { updateRenameDialogField } from "./renameDialogFieldState.js";
import { singleObjectRenameRow } from "./singleObjectRenameState.js";
import { SingleObjectRenameDialog } from "./SingleObjectRenameDialog.js";
import { type RenameDialogFormFieldChange, useRenameDialogForm } from "./useRenameDialogForm.js";

interface RenameDialogProps {
  dialog: RenameDialogState;
  setDialog(update: DialogStateUpdater): void;
  confirmRename(): Promise<void>;
}

export function RenameDialog({
  dialog,
  setDialog,
  confirmRename,
}: RenameDialogProps): ReactElement {
  const form = useRenameDialogForm({ confirmRename, dialog });
  const singleObject = singleObjectRenameRow(dialog);
  const onFieldChange: RenameDialogFormFieldChange = (field, value) =>
    updateRenameDialogField(setDialog, dialog, field, value);

  if (singleObject) {
    return (
      <SingleObjectRenameDialog
        dialog={dialog}
        form={form}
        onFieldChange={onFieldChange}
        singleObject={singleObject}
      />
    );
  }

  return <BatchRenameDialog dialog={dialog} form={form} onFieldChange={onFieldChange} />;
}
