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
      <AppButton
        aria-label="Download"
        icon={<Download />}
        onClick={onDownload}
        title="Download"
        variant="primary"
      />
      <AppButton
        aria-label="Rename or move"
        icon={<Edit3 />}
        onClick={onRename}
        title="Rename or move"
      />
      <AppButton aria-label="Delete" icon={<Trash2 />} onClick={onDelete} title="Delete" />
    </div>
  );
}
