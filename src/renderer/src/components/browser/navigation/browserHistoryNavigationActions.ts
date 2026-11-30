import { navigateFromMouseButton, suppressNativeHistoryNavigation } from "./browserNavigation.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface BrowserHistoryNavigationActions {
	navigateFromMouseButton: typeof navigateFromMouseButton;
	suppressNativeHistoryNavigation: typeof suppressNativeHistoryNavigation;
}

const browserHistoryNavigationActions: BrowserHistoryNavigationActions = {
	navigateFromMouseButton,
	suppressNativeHistoryNavigation,
};

// TRANSITIONAL(untangle): remove with app/controller
export function createBrowserHistoryNavigationActions(_options?: unknown): BrowserHistoryNavigationActions {
	return browserHistoryNavigationActions;
}
