import type { ReactElement } from "react";
import { Trash2, X } from "lucide-react";
import { Button } from "#components/ui/button";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";

interface ConfirmRemoveConnectionDialogProps {
  dialog: Extract<DialogState, { kind: "confirm-remove-connection" }>;
  setDialog(value: DialogStateUpdater): void;
  confirmRemoveConnection(): Promise<void>;
}

export function ConfirmRemoveConnectionDialog({
  dialog,
  setDialog,
  confirmRemoveConnection,
}: ConfirmRemoveConnectionDialogProps): ReactElement {
  return (
    <div className="dialog-stack">
      <h2>Remove Connection</h2>
      <p>
        Remove {dialog.connection.displayName}? Its stored secret will be deleted from this app.
      </p>
      <div className="dialog-actions">
        <Button
          aria-label="Cancel remove connection"
          onClick={() => setDialog({ kind: "none" })}
          type="button"
          variant="outline"
        >
          <X data-icon="inline-start" />
          Cancel
        </Button>
        <Button
          aria-label="Confirm remove connection"
          onClick={() => void confirmRemoveConnection()}
          type="button"
          variant="destructive"
        >
          <Trash2 data-icon="inline-start" />
          Remove
        </Button>
      </div>
    </div>
  );
}
