import type { ReactElement } from "react";
import { Separator } from "#components/ui/separator";
import type { ObjectRow } from "../../../../../shared/types.js";
import { buildSelectionActionAvailability } from "../../../commands/selectionActionAvailability.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import { useRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { useFolderSizeRequestLifecycle } from "../../../state/requestLifecycleStore.js";
import type { InspectorActions } from "../details/inspectorTypes.js";
import { SelectionInspectorCopyActions } from "./SelectionInspectorCopyActions.js";
import { SelectionInspectorPrimaryActions } from "./SelectionInspectorPrimaryActions.js";
import { SelectionInspectorRowList } from "./SelectionInspectorRowList.js";
import { SelectionInspectorSummary } from "./SelectionInspectorSummary.js";
import { buildSelectionInspectorModel } from "./selectionInspectorModel.js";

interface SelectionInspectorProps extends Pick<
  InspectorActions,
  | "onCalculateSize"
  | "onCopyBucket"
  | "onCopyKeys"
  | "onCopyUris"
  | "onDelete"
  | "onDownload"
  | "onRename"
> {
  bucket?: string;
  rows: ObjectRow[];
}

export function SelectionInspector({
  bucket,
  rows,
  onCalculateSize,
  onCopyBucket,
  onCopyKeys,
  onCopyUris,
  onDelete,
  onDownload,
  onRename,
}: SelectionInspectorProps): ReactElement {
  const model = buildSelectionInspectorModel(rows);
  const activeTab = useRendererActiveTab();
  const requestLifecycle = useFolderSizeRequestLifecycle();
  const availability = buildSelectionActionAvailability({
    bucket,
    prefixRequests: requestLifecycle.folderSizePrefixRequests,
    rows,
    source: dialogSourceFromTab(activeTab),
  });

  return (
    <>
      <div className="flex flex-col gap-2 p-3">
        <SelectionInspectorPrimaryActions
          onDelete={onDelete}
          onDownload={onDownload}
          onRename={onRename}
        />
        <SelectionInspectorCopyActions
          availability={availability}
          bucket={bucket}
          onCalculateSize={onCalculateSize}
          onCopyBucket={onCopyBucket}
          onCopyKeys={onCopyKeys}
          onCopyUris={onCopyUris}
        />
      </div>
      <Separator />
      <SelectionInspectorSummary bucket={bucket} model={model} selectedCount={rows.length} />
      {rows.length > 1 && <Separator />}
      <SelectionInspectorRowList model={model} selectedCount={rows.length} />
    </>
  );
}
