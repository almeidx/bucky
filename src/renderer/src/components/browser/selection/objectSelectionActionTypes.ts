import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import type { ObjectSelectionCleanupActions, ObjectSelectionFocusActions } from "./objectSelectionControllerTypes.js";
import type { ObjectSelectionMutationCoordinator } from "./objectSelectionMutationCoordinator.js";

export interface PointerSelectionModifiers {
	shiftKey: boolean;
	toggleKey: boolean;
}

export interface ObjectSelectionActionRunnerOptions {
	cleanupActions: ObjectSelectionCleanupActions;
	closeContextMenus: () => void;
	focusActions: ObjectSelectionFocusActions;
	latestActiveTab: () => BrowseTabState | undefined;
	latestFocusedRowId: () => string | undefined;
	latestRows: () => ObjectRow[];
	latestSelectionAnchorRowId: () => string | undefined;
	latestVisibleRows: () => ObjectRow[];
	loadInspector: (key: string) => Promise<void>;
	mutationCoordinator?: ObjectSelectionMutationCoordinator;
	updateViewState: (patch: Partial<BrowseTabState>, failureLabel: string) => Promise<boolean>;
}

export interface ObjectSelectionActions {
	applySelectedRows: (rows: ObjectRow[]) => Promise<boolean>;
	applySelectedRowsByIds: (rowIds: string[]) => Promise<boolean>;
	clearSelectedRows: () => Promise<void>;
	selectAllLoaded: () => Promise<void>;
	selectRow: (row: ObjectRow, index: number, modifiers: PointerSelectionModifiers) => Promise<void>;
}
