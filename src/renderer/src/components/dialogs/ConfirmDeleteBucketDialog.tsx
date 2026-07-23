import type { ReactElement } from "react";
import { Trash2, X } from "lucide-react";
import { Alert, AlertDescription } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { Input } from "../ui/input.js";
import { isDeleteBucketDisabled, isDialogSubmitEvent } from "./deleteDialogState.js";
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
  return (
    <div className="dialog-stack">
      <h2>
        {isLocalPinnedBucketRemoval(dialog.bucket) ? "Remove Pinned Bucket" : "Delete Bucket"}
      </h2>
      {isLocalPinnedBucketRemoval(dialog.bucket) ? (
        <p>Remove pinned bucket {dialog.bucket.name} from this connection?</p>
      ) : (
        <p>
          Delete bucket {dialog.bucket.name}? The bucket must be empty before the provider will
          delete it.
        </p>
      )}
      <Alert variant="destructive">
        <AlertDescription>
          {isLocalPinnedBucketRemoval(dialog.bucket)
            ? "This only removes the local pin."
            : "This cannot be undone."}{" "}
          Type {dialog.bucket.name} to confirm.
        </AlertDescription>
      </Alert>
      <Input
        aria-label="Typed bucket delete confirmation"
        value={dialog.typed}
        onChange={(event) => setDialog({ ...dialog, typed: event.currentTarget.value })}
        onKeyDown={(event) => {
          if (isDialogSubmitEvent(event) && !isDeleteBucketDisabled(dialog)) {
            event.preventDefault();
            void confirmDeleteBucket();
          }
        }}
      />
      <div className="dialog-actions">
        <Button
          aria-label="Cancel delete bucket"
          onClick={() => setDialog({ kind: "none" })}
          type="button"
          variant="outline"
        >
          <X data-icon="inline-start" />
          Cancel
        </Button>
        <Button
          aria-label={
            isLocalPinnedBucketRemoval(dialog.bucket)
              ? "Confirm remove pinned bucket"
              : "Confirm delete bucket"
          }
          disabled={isDeleteBucketDisabled(dialog)}
          onClick={() => void confirmDeleteBucket()}
          type="button"
          variant="destructive"
        >
          <Trash2 data-icon="inline-start" />
          {isLocalPinnedBucketRemoval(dialog.bucket) ? "Remove Pin" : "Delete Bucket"}
        </Button>
      </div>
    </div>
  );
}
