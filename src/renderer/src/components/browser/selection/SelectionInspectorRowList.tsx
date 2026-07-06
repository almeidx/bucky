import { File, FolderOpen } from "lucide-react";
import type { ReactElement } from "react";
import { formatRowTypeForDisplay } from "../../../formatters.js";
import type { SelectionInspectorModel } from "./selectionInspectorModel.js";

interface SelectionInspectorRowListProps {
  model: SelectionInspectorModel;
  selectedCount: number;
}

export function SelectionInspectorRowList({
  model,
  selectedCount,
}: SelectionInspectorRowListProps): ReactElement | null {
  if (selectedCount <= 1) {
    return null;
  }

  return (
    <div className="selection-list" aria-label="Selected rows">
      {model.visibleRows.map((row) => (
        <div key={row.id}>
          {row.type === "prefix" ? <FolderOpen /> : <File />}
          <code>{row.key}</code>
          <span>{formatRowTypeForDisplay(row)}</span>
        </div>
      ))}
      {model.hiddenRowCount > 0 && <small>{model.hiddenRowCount} more selected</small>}
    </div>
  );
}
