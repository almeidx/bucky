import type { ReactElement } from "react";
import { DescriptionList } from "#components/DescriptionList";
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
    <DescriptionList
      items={[
        { label: "Current key", value: singleObject.key },
        { label: "Folder", value: dialog.source.prefix || "Bucket root" },
      ]}
    />
  );
}
