import type { KeyboardEvent, MouseEvent } from "react";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { getVisibleObjectRows } from "../shell/useBrowserViewModel.js";
import {
	clearSelectedRows,
	currentKeyboardRowIndex,
	handleTableKeyDown,
	openRowContextMenu,
	selectAllLoaded,
	selectRow,
} from "./objectSelection.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ObjectSelectionController {
	clearSelectedRows: () => Promise<void>;
	currentKeyboardRowIndex: (tab: BrowseTabState) => number | undefined;
	handleTableKeyDown: (event: KeyboardEvent<HTMLElement>) => Promise<void>;
	openRowContextMenu: (row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>) => Promise<void>;
	rowAtKeyboardFocus: (tab: BrowseTabState) => ObjectRow | undefined;
	selectAllLoaded: () => Promise<void>;
	selectRow: (row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>) => Promise<void>;
}

const objectSelectionController: ObjectSelectionController = {
	clearSelectedRows,
	currentKeyboardRowIndex,
	handleTableKeyDown,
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
