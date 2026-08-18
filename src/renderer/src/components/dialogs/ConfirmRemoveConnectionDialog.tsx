import { Trash2, X } from "lucide-react";
import type { FormEvent, ReactElement } from "react";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "#components/ui/alert-dialog";
import { Spinner } from "#components/ui/spinner";
import type { DialogState } from "../../state/dialogStore.js";
import { usePendingDialogAction } from "./usePendingDialogAction.js";
import { DialogErrorAlert } from "./DialogErrorAlert.js";
import { connectionRemovalIdentity } from "./connectionRemovalPresentation.js";

interface ConfirmRemoveConnectionDialogProps {
  dialog: Extract<DialogState, { kind: "confirm-remove-connection" }>;
  confirmRemoveConnection(): Promise<void>;
}

export function ConfirmRemoveConnectionDialog({
  dialog,
  confirmRemoveConnection,
}: ConfirmRemoveConnectionDialogProps): ReactElement {
  const { pending, run } = usePendingDialogAction(confirmRemoveConnection);
  const retry = Boolean(dialog.error);

  function submitRemoval(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void run();
  }

  return (
    <form aria-busy={pending} className="contents" onSubmit={submitRemoval}>
      <AlertDialogHeader>
        <AlertDialogMedia>
          <Trash2 aria-hidden="true" />
        </AlertDialogMedia>
        <AlertDialogTitle className="break-words">
          Remove “{dialog.connection.displayName}”?
        </AlertDialogTitle>
        <AlertDialogDescription className="break-words">
          {connectionRemovalIdentity(dialog.connection)}. Bucky will delete this saved connection
          and its stored secret; buckets and objects are unchanged.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <DialogErrorAlert message={dialog.error} title="Connection not removed" />
      <AlertDialogFooter className="flex-col sm:flex-row">
        <AlertDialogCancel aria-label="Cancel remove connection" disabled={pending} type="button">
          <X data-icon="inline-start" />
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          aria-label={
            pending
              ? `Removing ${dialog.connection.displayName} connection`
              : retry
                ? "Retry remove connection"
                : "Confirm remove connection"
          }
          disabled={pending}
          type="submit"
          variant="destructive"
        >
          {pending ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : (
            <Trash2 data-icon="inline-start" />
          )}
          {pending ? "Removing" : retry ? "Retry" : "Remove"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}
