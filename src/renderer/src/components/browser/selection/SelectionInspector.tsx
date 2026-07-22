import type { ReactElement } from "react";
import { Separator } from "#components/ui/separator";
import type { ObjectRow } from "../../../../../shared/types.js";
import type { InspectorActions } from "../details/inspectorTypes.js";
import { SelectionInspectorCopyActions } from "./SelectionInspectorCopyActions.js";
import { SelectionInspectorPrimaryActions } from "./SelectionInspectorPrimaryActions.js";
import { SelectionInspectorRowList } from "./SelectionInspectorRowList.js";
import { SelectionInspectorSummary } from "./SelectionInspectorSummary.js";
import { buildSelectionInspectorModel } from "./selectionInspectorModel.js";

interface SelectionInspectorProps extends Pick<
  InspectorActions,
  "onCopyBucket" | "onCopyKeys" | "onCopyUris" | "onDelete" | "onDownload" | "onRename"
> {
  bucket?: string;
  rows: ObjectRow[];
}

export function SelectionInspector({
  bucket,
  rows,
  onCopyBucket,
  onCopyKeys,
  onCopyUris,
  onDelete,
  onDownload,
  onRename,
}: SelectionInspectorProps): ReactElement {
  const model = buildSelectionInspectorModel(rows);

  return (
    <>
      <SelectionInspectorPrimaryActions
        onDelete={onDelete}
        onDownload={onDownload}
        onRename={onRename}
      />
      <Separator />
      <SelectionInspectorSummary bucket={bucket} model={model} selectedCount={rows.length} />
      <Separator />
      <SelectionInspectorCopyActions
        bucket={bucket}
        onCopyBucket={onCopyBucket}
        onCopyKeys={onCopyKeys}
        onCopyUris={onCopyUris}
      />
      {rows.length > 1 && <Separator />}
      <SelectionInspectorRowList model={model} selectedCount={rows.length} />
    </>
  );
}
