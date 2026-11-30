import {
	activateTab,
	closeActiveTab,
	closeTab,
	closeTabFromAuxClick,
	openNewTab,
	useCreatingNewTab,
} from "./tabLifecycle.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface TabLifecycleActions {
	activateTab: typeof activateTab;
	closeActiveTab: typeof closeActiveTab;
	closeTab: typeof closeTab;
	closeTabFromAuxClick: typeof closeTabFromAuxClick;
	creatingNewTab: boolean;
	openNewTab: typeof openNewTab;
}

// TRANSITIONAL(untangle): remove with app/controller
export function useTabLifecycleActions(_options?: unknown): TabLifecycleActions {
	return {
		activateTab,
		closeActiveTab,
		closeTab,
		closeTabFromAuxClick,
		creatingNewTab: useCreatingNewTab(),
		openNewTab,
	};
}
