import { Trash2, X } from "lucide-react";
import type { FormEvent, ReactElement } from "react";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "#components/ui/alert-dialog";
import type { DialogState } from "../../state/dialogStore.js";

interface ConfirmRemoveConnectionDialogProps {
  dialog: Extract<DialogState, { kind: "confirm-remove-connection" }>;
  confirmRemoveConnection(): Promise<void>;
}

export function ConfirmRemoveConnectionDialog({
  dialog,
  confirmRemoveConnection,
}: ConfirmRemoveConnectionDialogProps): ReactElement {
  function submitRemoval(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void confirmRemoveConnection();
  }

  return (
    <form className="contents" onSubmit={submitRemoval}>
      <AlertDialogHeader>
        <AlertDialogTitle>Remove Connection</AlertDialogTitle>
        <AlertDialogDescription>
          Remove {dialog.connection.displayName}? Its stored secret will be deleted from this app.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel aria-label="Cancel remove connection" type="button">
          <X data-icon="inline-start" />
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          aria-label="Confirm remove connection"
          type="submit"
          variant="destructive"
        >
          <Trash2 data-icon="inline-start" />
          Remove
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}
