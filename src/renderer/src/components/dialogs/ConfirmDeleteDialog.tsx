import type { ReactElement } from "react";
import { Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { Input } from "../ui/input.js";
import { isConfirmDeleteDisabled, isDialogSubmitEvent } from "./deleteDialogState.js";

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
  return (
    <div className="dialog-stack">
      <h2>Delete</h2>
      <p>{dialog.plan.message}</p>
      {dialog.plan.versioningWarning && (
        <Alert variant="destructive">
          <AlertDescription>{dialog.plan.versioningWarning}</AlertDescription>
        </Alert>
      )}
      <ul>
        {dialog.plan.examples.map((key) => (
          <li key={key}>{key}</li>
        ))}
      </ul>
      {dialog.plan.level === "typed" && (
        <Input
          aria-label="Typed delete confirmation"
          value={dialog.typed}
          onChange={(event) => setDialog({ ...dialog, typed: event.currentTarget.value })}
          onKeyDown={(event) => {
            if (isDialogSubmitEvent(event) && !isConfirmDeleteDisabled(dialog)) {
              event.preventDefault();
              void confirmDelete();
            }
          }}
        />
      )}
      <Button
        aria-label="Confirm delete"
        disabled={isConfirmDeleteDisabled(dialog)}
        onClick={() => void confirmDelete()}
        type="button"
        variant="destructive"
      >
        <Trash2 data-icon="inline-start" />
        Delete
      </Button>
    </div>
  );
}
