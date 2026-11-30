import type { ReactElement } from "react";
import { Separator } from "#components/ui/separator";
import type { ObjectRow } from "../../../../../shared/types.js";
import { buildSelectionActionAvailability } from "../../../commands/selectionActionAvailability.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import { useRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { useFolderSizeRequestLifecycle } from "../../../state/requestLifecycleStore.js";
import { SelectionInspectorCopyActions } from "./SelectionInspectorCopyActions.js";
import { buildSelectionInspectorModel } from "./selectionInspectorModel.js";
import { SelectionInspectorPrimaryActions } from "./SelectionInspectorPrimaryActions.js";
import { SelectionInspectorRowList } from "./SelectionInspectorRowList.js";
import { SelectionInspectorSummary } from "./SelectionInspectorSummary.js";

interface SelectionInspectorProps {
	bucket?: string;
	rows: ObjectRow[];
}

export function SelectionInspector({ bucket, rows }: SelectionInspectorProps): ReactElement {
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
				<SelectionInspectorPrimaryActions />
				<SelectionInspectorCopyActions availability={availability} bucket={bucket} />
			</div>
			<Separator />
			<SelectionInspectorSummary bucket={bucket} model={model} selectedCount={rows.length} />
			{rows.length > 1 && <Separator />}
			<SelectionInspectorRowList model={model} selectedCount={rows.length} />
		</>
	);
}
