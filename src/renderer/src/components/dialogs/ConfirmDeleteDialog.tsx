import { Trash2 } from "lucide-react";
import type { FormEvent, ReactElement } from "react";
import { Alert, AlertDescription } from "#components/ui/alert";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "#components/ui/alert-dialog";
import { Field, FieldGroup, FieldLabel } from "#components/ui/field";
import { PreviewItemList } from "#components/PreviewItemList";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { Input } from "../ui/input.js";
import { isConfirmDeleteDisabled } from "./deleteDialogState.js";

interface ConfirmDeleteDialogProps {
  dialog: Extract<DialogState, { kind: "confirm-delete" }>;
  setDialog(value: DialogStateUpdater): void;
  confirmDelete(): Promise<void>;
}

export function ConfirmDeleteDialog({
  dialog,
  setDialog,
  confirmDelete,
}: ConfirmDeleteDialogProps): ReactElement {
  const deleteDisabled = isConfirmDeleteDisabled(dialog);

  function submitDelete(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!deleteDisabled) {
      void confirmDelete();
    }
  }

  return (
    <form className="contents" onSubmit={submitDelete}>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete</AlertDialogTitle>
        <AlertDialogDescription>{dialog.plan.message}</AlertDialogDescription>
      </AlertDialogHeader>
      {dialog.plan.versioningWarning && (
        <Alert variant="destructive">
          <AlertDescription>{dialog.plan.versioningWarning}</AlertDescription>
        </Alert>
      )}
      <PreviewItemList aria-label="Objects to delete" items={dialog.plan.examples} />
      {dialog.plan.level === "typed" && (
        <FieldGroup>
          <Field data-invalid={deleteDisabled}>
            <FieldLabel className="sr-only" htmlFor="typed-delete-confirmation">
              Typed delete confirmation
            </FieldLabel>
            <Input
              aria-invalid={deleteDisabled}
              id="typed-delete-confirmation"
              value={dialog.typed}
              onChange={(event) => setDialog({ ...dialog, typed: event.currentTarget.value })}
            />
          </Field>
        </FieldGroup>
      )}
      <AlertDialogFooter>
        <AlertDialogCancel aria-label="Cancel delete" type="button">
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          aria-label="Confirm delete"
          disabled={deleteDisabled}
          type="submit"
          variant="destructive"
        >
          <Trash2 data-icon="inline-start" />
          Delete
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}
