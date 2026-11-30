import {
	type BrowserNavigationDirection,
	type HistoryMouseEvent,
	navigateFromMouseButton,
	suppressNativeHistoryNavigation,
} from "./browserNavigation.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface BrowserHistoryNavigationActions {
	navigateFromMouseButton: (event: HistoryMouseEvent) => void;
	suppressNativeHistoryNavigation: (event: HistoryMouseEvent) => void;
}

// TRANSITIONAL(untangle): remove with app/controller
export function createBrowserHistoryNavigationActions({
	navigateHistory,
}: {
	navigateHistory: (direction: BrowserNavigationDirection) => void | Promise<void>;
}): BrowserHistoryNavigationActions {
	return {
		navigateFromMouseButton: (event) => navigateFromMouseButton(event, navigateHistory),
		suppressNativeHistoryNavigation,
	};
}
