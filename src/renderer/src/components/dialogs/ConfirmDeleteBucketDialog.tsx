import { PinOff, Trash2, X } from "lucide-react";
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "#components/ui/field";
import { Spinner } from "#components/ui/spinner";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { Input } from "../ui/input.js";
import { isDeleteBucketDisabled } from "./deleteDialogState.js";
import { isLocalPinnedBucketRemoval } from "./dialogHelpers.js";
import { typedConfirmationErrorMessage } from "./typedConfirmationValidation.js";
import { usePendingDialogAction } from "./usePendingDialogAction.js";
import { DialogErrorAlert } from "./DialogErrorAlert.js";

const TYPED_BUCKET_DELETE_CONFIRMATION_ERROR_ID = "typed-bucket-delete-confirmation-error";
const TYPED_BUCKET_DELETE_CONFIRMATION_DESCRIPTION_ID =
  "typed-bucket-delete-confirmation-description";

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
  const confirmationError = dialog.typed
    ? typedConfirmationErrorMessage(dialog.typed, dialog.bucket.name)
    : undefined;
  const confirmationInvalid = Boolean(confirmationError);
  const { pending, run } = usePendingDialogAction(confirmDeleteBucket);
  const retry = Boolean(dialog.error);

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
          {localPinRemoval ? <PinOff aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
        </AlertDialogMedia>
        <AlertDialogTitle>
          {localPinRemoval ? "Remove Pinned Bucket" : "Delete Bucket"}
        </AlertDialogTitle>
        <AlertDialogDescription className="min-w-0 break-words">
          {localPinRemoval
            ? "Remove the local pin for bucket "
            : "Permanently delete remote bucket "}
          <span className="break-all">{dialog.bucket.name}</span>
          {localPinRemoval ? " from this connection?" : "?"}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <DialogErrorAlert message={dialog.error} />
      <Alert variant={localPinRemoval ? "default" : "destructive"}>
        <AlertDescription>
          {localPinRemoval
            ? "Only the saved pin is removed; the remote bucket and its contents are unchanged."
            : "Remove every object, object version, and delete marker first. S3 only deletes an empty bucket, and deletion cannot be undone."}
        </AlertDescription>
      </Alert>
      <FieldGroup>
        <Field data-disabled={pending} data-invalid={confirmationInvalid}>
          <FieldLabel htmlFor="typed-bucket-delete-confirmation">Confirmation</FieldLabel>
          <Input
            aria-describedby={`${TYPED_BUCKET_DELETE_CONFIRMATION_DESCRIPTION_ID}${
              confirmationError ? ` ${TYPED_BUCKET_DELETE_CONFIRMATION_ERROR_ID}` : ""
            }`}
            aria-invalid={confirmationInvalid}
            disabled={pending}
            id="typed-bucket-delete-confirmation"
            required
            value={dialog.typed}
            onChange={(event) => setDialog({ ...dialog, typed: event.currentTarget.value })}
          />
          <FieldDescription
            className="min-w-0 break-words"
            id={TYPED_BUCKET_DELETE_CONFIRMATION_DESCRIPTION_ID}
          >
            Type <span className="break-all">{dialog.bucket.name}</span> exactly to continue.
          </FieldDescription>
          {confirmationError && (
            <FieldError id={TYPED_BUCKET_DELETE_CONFIRMATION_ERROR_ID}>
              Confirmation does not match.
            </FieldError>
          )}
        </Field>
      </FieldGroup>
      <AlertDialogFooter>
        <AlertDialogCancel
          aria-label={localPinRemoval ? "Cancel remove pinned bucket" : "Cancel delete bucket"}
          disabled={pending}
          type="button"
        >
          <X data-icon="inline-start" />
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          aria-label={
            pending
              ? localPinRemoval
                ? "Removing pinned bucket"
                : "Deleting bucket"
              : retry
                ? localPinRemoval
                  ? "Retry remove pinned bucket"
                  : "Retry delete bucket"
                : localPinRemoval
                  ? "Confirm remove pinned bucket"
                  : "Confirm delete bucket"
          }
          disabled={deleteDisabled || pending}
          type="submit"
          variant={localPinRemoval ? "secondary" : "destructive"}
        >
          {pending ? (
            <Spinner data-icon="inline-start" />
          ) : localPinRemoval ? (
            <PinOff data-icon="inline-start" />
          ) : (
            <Trash2 data-icon="inline-start" />
          )}
          {pending
            ? localPinRemoval
              ? "Removing Pin"
              : "Deleting Bucket"
            : retry
              ? localPinRemoval
                ? "Retry Remove Pin"
                : "Retry Delete Bucket"
              : localPinRemoval
                ? "Remove Pin"
                : "Delete Bucket"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}
