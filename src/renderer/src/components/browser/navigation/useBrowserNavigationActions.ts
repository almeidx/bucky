import { navigateHistory, navigateUp, openFolderInNewTab, openRow } from "./browserNavigation.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface BrowserNavigationActions {
	navigateHistory: typeof navigateHistory;
	navigateUp: typeof navigateUp;
	openFolderInNewTab: typeof openFolderInNewTab;
	openRow: typeof openRow;
}

const browserNavigationActions: BrowserNavigationActions = { navigateHistory, navigateUp, openFolderInNewTab, openRow };

// TRANSITIONAL(untangle): remove with app/controller
export function useBrowserNavigationActions(_options?: unknown): BrowserNavigationActions {
	return browserNavigationActions;
}
