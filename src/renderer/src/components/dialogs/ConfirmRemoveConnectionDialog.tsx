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

interface ConfirmRemoveConnectionDialogProps {
  dialog: Extract<DialogState, { kind: "confirm-remove-connection" }>;
  confirmRemoveConnection(): Promise<void>;
}

export function ConfirmRemoveConnectionDialog({
  dialog,
  confirmRemoveConnection,
}: ConfirmRemoveConnectionDialogProps): ReactElement {
  const { pending, run } = usePendingDialogAction(confirmRemoveConnection);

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
        <AlertDialogTitle>Remove Connection</AlertDialogTitle>
        <AlertDialogDescription>
          Remove {dialog.connection.displayName}? Its stored secret will be deleted from this app.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <DialogErrorAlert message={dialog.error} />
      <AlertDialogFooter>
        <AlertDialogCancel aria-label="Cancel remove connection" disabled={pending} type="button">
          <X data-icon="inline-start" />
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          aria-label={pending ? "Removing connection" : "Confirm remove connection"}
          disabled={pending}
          type="submit"
          variant="destructive"
        >
          {pending ? <Spinner data-icon="inline-start" /> : <Trash2 data-icon="inline-start" />}
          {pending ? "Removing" : "Remove"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}
