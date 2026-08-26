import type { ReactElement } from "react";
import type { ObjectDialogState } from "../../state/dialogState.js";
import type { DialogStateUpdater, RenameDialogState } from "../../state/dialogStore.js";
import { BatchRenameDialog } from "./BatchRenameDialog.js";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog.js";
import { CreateObjectDialog } from "./CreateObjectDialog.js";
import { PresignDialogAdapter } from "./DialogContentAdapters.js";
import type { ObjectDialogContentProps as ObjectDialogActions } from "./DialogRenderer.types.js";
import { MetadataRewriteDialog } from "./MetadataRewriteDialog.js";
import { SingleObjectRenameDialog } from "./SingleObjectRenameDialog.js";
import { TagsDialog } from "./TagsDialog.js";
import { assertNever } from "./dialogContentExhaustive.js";
import { updateRenameDialogField } from "./renameDialogFieldState.js";
import { singleObjectRenameRow } from "./singleObjectRenameState.js";
import { type RenameDialogFormFieldChange, useRenameDialogForm } from "./useRenameDialogForm.js";

interface ObjectDialogContentProps {
  dialog: ObjectDialogState;
  props: ObjectDialogActions;
}

export function ObjectDialogContent({ dialog, props }: ObjectDialogContentProps): ReactElement {
  const { setDialog } = props;
  switch (dialog.kind) {
    case "create-object":
      return (
        <CreateObjectDialog
          dialog={dialog}
          setDialog={setDialog}
          confirmCreateObject={props.confirmCreateObject}
        />
      );
    case "confirm-delete":
      return (
        <ConfirmDeleteDialog
          dialog={dialog}
          setDialog={setDialog}
          confirmDelete={props.confirmDelete}
        />
      );
    case "rename":
      return (
        <RenameDialog dialog={dialog} setDialog={setDialog} confirmRename={props.confirmRename} />
      );
    case "tags":
      return <TagsDialog dialog={dialog} setDialog={setDialog} confirmTags={props.confirmTags} />;
    case "metadata":
      return (
        <MetadataRewriteDialog
          dialog={dialog}
          setDialog={setDialog}
          confirmMetadata={props.confirmMetadata}
        />
      );
    case "presign":
      return (
        <PresignDialogAdapter
          dialog={dialog}
          setDialog={setDialog}
          confirmPresign={props.confirmPresign}
          copyPresignedUrl={props.copyPresignedUrl}
        />
      );
  }
  return assertNever(dialog);
}

interface RenameDialogProps {
  dialog: RenameDialogState;
  setDialog(update: DialogStateUpdater): void;
  confirmRename(attempt?: RenameDialogState): Promise<void>;
}

function RenameDialog({ dialog, setDialog, confirmRename }: RenameDialogProps): ReactElement {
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
