import type { ObjectRow } from "../../../../../shared/types.js";
import {
	type BrowserNavigationDirection,
	type BrowserNavigationInjected,
	navigateHistory,
	navigateUp,
	openFolderInNewTab,
	openRow,
} from "./browserNavigation.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface BrowserNavigationActions {
	navigateHistory: (direction: BrowserNavigationDirection) => Promise<void>;
	navigateUp: () => Promise<void>;
	openFolderInNewTab: (row: ObjectRow) => Promise<void>;
	openRow: (row: ObjectRow) => Promise<void>;
}

// TRANSITIONAL(untangle): remove with app/controller
export function useBrowserNavigationActions(injected: BrowserNavigationInjected): BrowserNavigationActions {
	return {
		navigateHistory: (direction) => navigateHistory(direction, injected),
		navigateUp: () => navigateUp(injected),
		openFolderInNewTab: (row) => openFolderInNewTab(row, injected),
		openRow: (row) => openRow(row, injected),
	};
}
