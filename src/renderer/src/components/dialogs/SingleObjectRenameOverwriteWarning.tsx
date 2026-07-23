import type { ReactElement } from "react";
import { Alert, AlertDescription } from "#components/ui/alert";
import type { ObjectRow } from "../../../../shared/types.js";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { singleObjectRenameDestinationKey } from "./singleObjectRenameState.js";

interface SingleObjectRenameOverwriteWarningProps {
  dialog: RenameDialogState;
  singleObject: ObjectRow;
}

export function SingleObjectRenameOverwriteWarning({
  dialog,
  singleObject,
}: SingleObjectRenameOverwriteWarningProps): ReactElement | null {
  if (dialog.remoteConflictPolicy !== "overwrite") {
    return null;
  }

  return (
    <Alert variant="destructive">
      <AlertDescription>
        Overwrite policy may replace this object:
        <ul>
          <li>{singleObjectRenameDestinationKey(dialog, singleObject)}</li>
        </ul>
      </AlertDescription>
    </Alert>
  );
}
