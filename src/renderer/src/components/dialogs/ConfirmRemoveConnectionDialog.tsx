import type { ReactElement } from "react";
import { Trash2, X } from "lucide-react";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { AppButton } from "../ui/AppButton.js";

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
        <AppButton
          aria-label="Cancel remove connection"
          onClick={() => setDialog({ kind: "none" })}
        >
          <X />
          Cancel
        </AppButton>
        <AppButton
          aria-label="Confirm remove connection"
          onClick={() => void confirmRemoveConnection()}
          variant="danger"
        >
          <Trash2 />
          Remove
        </AppButton>
      </div>
    </div>
  );
}
