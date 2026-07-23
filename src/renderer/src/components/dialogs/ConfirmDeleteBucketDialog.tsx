import { Trash2, X } from "lucide-react";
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
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { Input } from "../ui/input.js";
import { isDeleteBucketDisabled } from "./deleteDialogState.js";
import { isLocalPinnedBucketRemoval } from "./dialogHelpers.js";

interface ConfirmDeleteBucketDialogProps {
  dialog: Extract<DialogState, { kind: "confirm-delete-bucket" }>;
  setDialog(value: DialogStateUpdater): void;
  confirmDeleteBucket(): Promise<void>;
}

export function ConfirmDeleteBucketDialog({
  dialog,
  setDialog,
  confirmDeleteBucket,
}: ConfirmDeleteBucketDialogProps): ReactElement {
  const localPinRemoval = isLocalPinnedBucketRemoval(dialog.bucket);
  const deleteDisabled = isDeleteBucketDisabled(dialog);

  function submitDelete(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!deleteDisabled) {
      void confirmDeleteBucket();
    }
  }

  return (
    <form className="contents" onSubmit={submitDelete}>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {localPinRemoval ? "Remove Pinned Bucket" : "Delete Bucket"}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {localPinRemoval
            ? `Remove pinned bucket ${dialog.bucket.name} from this connection?`
            : `Delete bucket ${dialog.bucket.name}? The bucket must be empty before the provider will delete it.`}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <Alert variant="destructive">
        <AlertDescription>
          {localPinRemoval ? "This only removes the local pin." : "This cannot be undone."} Type{" "}
          {dialog.bucket.name} to confirm.
        </AlertDescription>
      </Alert>
      <FieldGroup>
        <Field data-invalid={deleteDisabled}>
          <FieldLabel className="sr-only" htmlFor="typed-bucket-delete-confirmation">
            Typed bucket delete confirmation
          </FieldLabel>
          <Input
            aria-invalid={deleteDisabled}
            id="typed-bucket-delete-confirmation"
            value={dialog.typed}
            onChange={(event) => setDialog({ ...dialog, typed: event.currentTarget.value })}
          />
        </Field>
      </FieldGroup>
      <AlertDialogFooter>
        <AlertDialogCancel aria-label="Cancel delete bucket" type="button">
          <X data-icon="inline-start" />
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          aria-label={localPinRemoval ? "Confirm remove pinned bucket" : "Confirm delete bucket"}
          disabled={deleteDisabled}
          type="submit"
          variant="destructive"
        >
          <Trash2 data-icon="inline-start" />
          {localPinRemoval ? "Remove Pin" : "Delete Bucket"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}
