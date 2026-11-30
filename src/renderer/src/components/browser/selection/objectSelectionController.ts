import type { KeyboardEvent, MouseEvent } from "react";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { getVisibleObjectRows } from "../shell/useBrowserViewModel.js";
import {
	applySelectedRows,
	applySelectedRowsByIds,
	clearSelectedRows,
	currentKeyboardRowIndex,
	handleTableKeyDown,
	openContextMenuForRow,
	openRowContextMenu,
	selectAllLoaded,
	selectRow,
} from "./objectSelection.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ObjectSelectionController {
	applySelectedRows: (rows: ObjectRow[]) => Promise<boolean>;
	applySelectedRowsByIds: (rowIds: string[]) => Promise<boolean>;
	clearSelectedRows: () => Promise<void>;
	currentKeyboardRowIndex: (tab: BrowseTabState) => number | undefined;
	handleTableKeyDown: (event: KeyboardEvent<HTMLElement>) => Promise<void>;
	openContextMenuForRow: (row: ObjectRow, index: number, x: number, y: number) => Promise<void>;
	openRowContextMenu: (row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>) => Promise<void>;
	rowAtKeyboardFocus: (tab: BrowseTabState) => ObjectRow | undefined;
	selectAllLoaded: () => Promise<void>;
	selectRow: (row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>) => Promise<void>;
}

const objectSelectionController: ObjectSelectionController = {
	applySelectedRows,
	applySelectedRowsByIds,
	clearSelectedRows,
	currentKeyboardRowIndex,
	handleTableKeyDown,
	openContextMenuForRow: (row, _index, x, y) => openContextMenuForRow(row, x, y),
	openRowContextMenu: (row, _index, event) => openRowContextMenu(row, event),
	rowAtKeyboardFocus: (tab) => {
		const index = currentKeyboardRowIndex(tab);
		return index === undefined ? undefined : getVisibleObjectRows()[index];
	},
	selectAllLoaded,
	selectRow,
};

// TRANSITIONAL(untangle): remove with app/controller
export function createObjectSelectionController(_options: object): ObjectSelectionController {
	return objectSelectionController;
}
