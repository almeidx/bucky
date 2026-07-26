import { Trash2 } from "lucide-react";
import type { FormEvent, ReactElement } from "react";
import { Alert, AlertDescription } from "#components/ui/alert";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "#components/ui/alert-dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "#components/ui/field";
import { Spinner } from "#components/ui/spinner";
import { PreviewItemList } from "#components/PreviewItemList";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { Input } from "../ui/input.js";
import { isConfirmDeleteDisabled } from "./deleteDialogState.js";
import { typedConfirmationErrorMessage } from "./typedConfirmationValidation.js";
import { usePendingDialogAction } from "./usePendingDialogAction.js";

const TYPED_DELETE_CONFIRMATION_ERROR_ID = "typed-delete-confirmation-error";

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
  const confirmationError = typedConfirmationErrorMessage(dialog.typed, dialog.plan.typedValue);
  const { pending, run } = usePendingDialogAction(confirmDelete);

  function submitDelete(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!deleteDisabled) {
      void run();
    }
  }

  return (
    <form aria-busy={pending} className="contents" onSubmit={submitDelete}>
      <AlertDialogHeader>
        <AlertDialogMedia>
          <Trash2 aria-hidden="true" />
        </AlertDialogMedia>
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
          <Field data-disabled={pending} data-invalid={deleteDisabled}>
            <FieldLabel className="sr-only" htmlFor="typed-delete-confirmation">
              Typed delete confirmation
            </FieldLabel>
            <Input
              aria-describedby={confirmationError ? TYPED_DELETE_CONFIRMATION_ERROR_ID : undefined}
              aria-invalid={deleteDisabled}
              disabled={pending}
              id="typed-delete-confirmation"
              value={dialog.typed}
              onChange={(event) => setDialog({ ...dialog, typed: event.currentTarget.value })}
            />
            {confirmationError && (
              <FieldError id={TYPED_DELETE_CONFIRMATION_ERROR_ID}>{confirmationError}</FieldError>
            )}
          </Field>
        </FieldGroup>
      )}
      <AlertDialogFooter>
        <AlertDialogCancel aria-label="Cancel delete" disabled={pending} type="button">
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          aria-label={pending ? "Deleting objects" : "Confirm delete"}
          disabled={deleteDisabled || pending}
          type="submit"
          variant="destructive"
        >
          {pending ? <Spinner data-icon="inline-start" /> : <Trash2 data-icon="inline-start" />}
          {pending ? "Deleting" : "Delete"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}
