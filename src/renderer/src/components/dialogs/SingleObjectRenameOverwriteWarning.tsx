import type { ReactElement } from "react";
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
    <div className="danger">
      <p>Overwrite policy may replace this object:</p>
      <ul>
        <li>{singleObjectRenameDestinationKey(dialog, singleObject)}</li>
      </ul>
    </div>
  );
}
