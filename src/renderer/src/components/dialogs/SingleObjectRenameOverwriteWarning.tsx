import type { ReactElement } from "react";
import { PreviewItemList } from "#components/PreviewItemList";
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
        <PreviewItemList
          aria-label="Object that may be overwritten"
          items={[singleObjectRenameDestinationKey(dialog, singleObject)]}
        />
      </AlertDescription>
    </Alert>
  );
}
