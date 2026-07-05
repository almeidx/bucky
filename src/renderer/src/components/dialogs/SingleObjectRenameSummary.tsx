import type { ReactElement } from "react";
import type { ObjectRow } from "../../../../shared/types.js";
import type { RenameDialogState } from "../../state/dialogStore.js";

interface SingleObjectRenameSummaryProps {
  dialog: RenameDialogState;
  singleObject: ObjectRow;
}

export function SingleObjectRenameSummary({
  dialog,
  singleObject,
}: SingleObjectRenameSummaryProps): ReactElement {
  return (
    <dl className="rename-file-summary">
      <dt>Current key</dt>
      <dd>{singleObject.key}</dd>
      <dt>Folder</dt>
      <dd>{dialog.source.prefix || "Bucket root"}</dd>
    </dl>
  );
}
