import type { Row } from "@tanstack/react-table";
import type { MouseEvent, ReactElement } from "react";
import { TableRow } from "#components/ui/table";
import type { ObjectRow } from "../../../../shared/types.js";
import { openRow } from "../listing/navigation/browserNavigation.js";
import { buildObjectTableRowPresentationModel } from "../listing/object-table/objectTableRowPresentationModel.js";
import { openFolderRowFromAuxClick } from "../listing/panel/browserPanelActions.js";
import { openRowContextMenu } from "../listing/row-selection/objectSelection.js";
import { SelectionContextMenuTrigger } from "../selection/SelectionContextMenuTrigger.js";
import type { ObjectTableFeatures } from "./objectTableColumnMetadata.js";
import { ObjectTableRowCells } from "./ObjectTableRowCells.js";

interface ObjectTableRowProps {
	activeCellElementId?: string;
	activeRowElementId?: string;
	index: number;
	rowModel: Row<ObjectTableFeatures, ObjectRow>;
	selected: boolean;
	virtualized: boolean;
	measureElement: (element: HTMLTableRowElement | null) => void;
	onRowSelect: (row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>) => void;
}

export function ObjectTableRow({
	activeCellElementId,
	activeRowElementId,
	index,
	rowModel,
	selected,
	virtualized,
	measureElement,
	onRowSelect,
}: ObjectTableRowProps): ReactElement {
	const row = rowModel.original;
	const model = buildObjectTableRowPresentationModel(row, index);
	return (
		<SelectionContextMenuTrigger
			triggerId={row.id}
			trigger={
				<TableRow
					aria-rowindex={model.ariaRowIndex}
					aria-selected={selected}
					data-active-row={activeRowElementId === model.elementId ? "true" : undefined}
					data-state={selected ? "selected" : undefined}
					data-index={index}
					data-object-row=""
					id={model.elementId}
					ref={(element) => {
						if (virtualized) {
							measureElement(element);
						}
					}}
					onClick={(event) => onRowSelect(row, index, event)}
					onAuxClick={(event) => openFolderRowFromAuxClick(row, event)}
					onContextMenu={(event) => void openRowContextMenu(row, event)}
					onDoubleClick={() => void openRow(row)}
				>
					<ObjectTableRowCells activeCellElementId={activeCellElementId} rowModel={rowModel} rowPresentation={model} />
				</TableRow>
			}
		/>
	);
}
