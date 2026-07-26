import { Trash2, X } from "lucide-react";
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
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { Input } from "../ui/input.js";
import { isDeleteBucketDisabled } from "./deleteDialogState.js";
import { isLocalPinnedBucketRemoval } from "./dialogHelpers.js";
import { typedConfirmationErrorMessage } from "./typedConfirmationValidation.js";
import { usePendingDialogAction } from "./usePendingDialogAction.js";

const TYPED_BUCKET_DELETE_CONFIRMATION_ERROR_ID = "typed-bucket-delete-confirmation-error";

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
  const confirmationError = typedConfirmationErrorMessage(dialog.typed, dialog.bucket.name);
  const { pending, run } = usePendingDialogAction(confirmDeleteBucket);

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
        <Field data-disabled={pending} data-invalid={deleteDisabled}>
          <FieldLabel className="sr-only" htmlFor="typed-bucket-delete-confirmation">
            Typed bucket delete confirmation
          </FieldLabel>
          <Input
            aria-describedby={
              confirmationError ? TYPED_BUCKET_DELETE_CONFIRMATION_ERROR_ID : undefined
            }
            aria-invalid={deleteDisabled}
            disabled={pending}
            id="typed-bucket-delete-confirmation"
            value={dialog.typed}
            onChange={(event) => setDialog({ ...dialog, typed: event.currentTarget.value })}
          />
          {confirmationError && (
            <FieldError id={TYPED_BUCKET_DELETE_CONFIRMATION_ERROR_ID}>
              {confirmationError}
            </FieldError>
          )}
        </Field>
      </FieldGroup>
      <AlertDialogFooter>
        <AlertDialogCancel aria-label="Cancel delete bucket" disabled={pending} type="button">
          <X data-icon="inline-start" />
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          aria-label={
            pending
              ? localPinRemoval
                ? "Removing pinned bucket"
                : "Deleting bucket"
              : localPinRemoval
                ? "Confirm remove pinned bucket"
                : "Confirm delete bucket"
          }
          disabled={deleteDisabled || pending}
          type="submit"
          variant="destructive"
        >
          {pending ? <Spinner data-icon="inline-start" /> : <Trash2 data-icon="inline-start" />}
          {pending ? "Working" : localPinRemoval ? "Remove Pin" : "Delete Bucket"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}
