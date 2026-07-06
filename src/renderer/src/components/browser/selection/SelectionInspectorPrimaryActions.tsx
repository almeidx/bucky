import { Download, Edit3, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../../ui/AppButton.js";
import type { InspectorActions } from "../details/inspectorTypes.js";

interface SelectionInspectorPrimaryActionsProps extends Pick<
  InspectorActions,
  "onDelete" | "onDownload" | "onRename"
> {}

export function SelectionInspectorPrimaryActions({
  onDelete,
  onDownload,
  onRename,
}: SelectionInspectorPrimaryActionsProps): ReactElement {
  return (
    <div className="inspector-actions">
      <AppButton aria-label="Download" onClick={onDownload} title="Download" variant="primary">
        <Download />
      </AppButton>
      <AppButton aria-label="Rename or move" onClick={onRename} title="Rename or move">
        <Edit3 />
      </AppButton>
      <AppButton aria-label="Delete" onClick={onDelete} title="Delete">
        <Trash2 />
      </AppButton>
    </div>
  );
}
