import type { KeyboardEvent, MouseEvent, RefObject } from "react";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import type { ContextMenuState } from "../../../state/contextMenuStore.js";
import type { ObjectSelectionMutationCoordinator } from "./objectSelectionMutationCoordinator.js";

export interface ObjectSelectionCleanupActions {
	clearInspectorDetails: () => void;
	clearPreview: () => void;
	isPreviewOverlayOpen: () => boolean;
}

export interface ObjectSelectionFocusActions {
	setFocusedRowId: (rowId: string | undefined) => void;
	setSelectionAnchorRowId: (rowId: string | undefined) => void;
}

export interface ObjectSelectionControllerOptions {
	cleanupActions: ObjectSelectionCleanupActions;
	focusActions: ObjectSelectionFocusActions;
	latestActiveTab: () => BrowseTabState | undefined;
	latestFocusedRowId: () => string | undefined;
	latestNavigationRowId: () => string | undefined;
	latestRows: () => ObjectRow[];
	latestSelectionAnchorRowId: () => string | undefined;
	latestVisibleRows: () => ObjectRow[];
	tableRef: RefObject<HTMLDivElement | null>;
	closeContextMenus: () => void;
	loadInspector: (key: string) => Promise<void>;
	mutationCoordinator?: ObjectSelectionMutationCoordinator;
	openRow: (row: ObjectRow) => Promise<void>;
	showContextMenu: (menu: ContextMenuState) => void;
	updateViewState: (patch: Partial<BrowseTabState>, failureLabel: string) => Promise<boolean>;
}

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
