import { updateActiveTab, updateViewState } from "./viewState.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ViewStateActions {
	updateActiveTab: typeof updateActiveTab;
	updateViewState: typeof updateViewState;
}

const viewStateActions: ViewStateActions = { updateActiveTab, updateViewState };

// TRANSITIONAL(untangle): remove with app/controller
export function useViewStateActions(_options?: unknown): ViewStateActions {
	return viewStateActions;
}
