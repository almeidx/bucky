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
import { Input } from "../../../components/ui/input.js";
import type { DeleteBucketDialogState } from "../../../state/dialogState.js";
import { setDialog } from "../../../state/dialogStore.js";
import { DialogErrorAlert } from "../../dialogs/DialogErrorAlert.js";
import type { DialogFocus } from "../../dialogs/DialogFrame.js";
import { typedConfirmationErrorMessage } from "../../dialogs/typedConfirmationValidation.js";
import { usePendingDialogAction } from "../../dialogs/usePendingDialogAction.js";
import { confirmDeleteBucket, isLocalPinnedBucketRemoval } from "./bucketDelete.js";

const TYPED_BUCKET_DELETE_CONFIRMATION_ERROR_ID = "typed-bucket-delete-confirmation-error";
const TYPED_BUCKET_DELETE_CONFIRMATION_DESCRIPTION_ID = "typed-bucket-delete-confirmation-description";

export const confirmDeleteBucketDialogFocus: DialogFocus<DeleteBucketDialogState> = {
	// The row or menu the dialog was opened from may be gone with the bucket;
	// focus then moves to what remains of the sidebar's bucket list.
	final:
		(dialog, { opener }) =>
		() =>
			(opener?.isConnected ? opener : null) ??
			findBucketTarget("[data-bucket-action-name]", dialog.bucket.name) ??
			findBucketTarget("[data-bucket-name]", dialog.bucket.name) ??
			document.querySelector<HTMLElement>("[data-bucket-action-name]") ??
			document.querySelector<HTMLElement>("[data-bucket-name]") ??
			document.querySelector<HTMLElement>("[data-bucket-actions-trigger]") ??
			document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']"),
};

function findBucketTarget(selector: string, bucketName: string): HTMLElement | undefined {
	return Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
		(element) => element.dataset.bucketActionName === bucketName || element.dataset.bucketName === bucketName,
	);
}

export function isDeleteBucketDisabled(dialog: DeleteBucketDialogState): boolean {
	return dialog.typed !== dialog.bucket.name;
}

export function ConfirmDeleteBucketDialog({ dialog }: { dialog: DeleteBucketDialogState }): ReactElement {
	const localPinRemoval = isLocalPinnedBucketRemoval(dialog.bucket);
	const deleteDisabled = isDeleteBucketDisabled(dialog);
	const confirmationError = dialog.typed ? typedConfirmationErrorMessage(dialog.typed, dialog.bucket.name) : undefined;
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
				<AlertDialogTitle>{localPinRemoval ? "Remove Pinned Bucket" : "Delete Bucket"}</AlertDialogTitle>
				<AlertDialogDescription className="min-w-0 break-words">
					{localPinRemoval ? "Remove the local pin for bucket " : "Permanently delete remote bucket "}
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
					<FieldDescription className="min-w-0 break-words" id={TYPED_BUCKET_DELETE_CONFIRMATION_DESCRIPTION_ID}>
						Type <span className="break-all">{dialog.bucket.name}</span> exactly to continue.
					</FieldDescription>
					{confirmationError && (
						<FieldError id={TYPED_BUCKET_DELETE_CONFIRMATION_ERROR_ID}>Confirmation does not match.</FieldError>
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
