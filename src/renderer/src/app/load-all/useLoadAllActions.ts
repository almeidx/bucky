import { cancelLoadAllRows, confirmLoadAll, requestLoadAll } from "./loadAll.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface LoadAllActions {
	cancelLoadAllRows: typeof cancelLoadAllRows;
	confirmLoadAll: typeof confirmLoadAll;
	requestLoadAll: typeof requestLoadAll;
}

const loadAllActions: LoadAllActions = { cancelLoadAllRows, confirmLoadAll, requestLoadAll };

// TRANSITIONAL(untangle): remove with app/controller
export function useLoadAllActions(_options?: unknown): LoadAllActions {
	return loadAllActions;
}
