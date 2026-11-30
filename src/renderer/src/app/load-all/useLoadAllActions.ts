import { cancelLoadAllRows, confirmLoadAll, type LoadAllDeps, requestLoadAll } from "./loadAll.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface LoadAllActions {
	cancelLoadAllRows: typeof cancelLoadAllRows;
	confirmLoadAll: () => Promise<void>;
	requestLoadAll: typeof requestLoadAll;
}

// TRANSITIONAL(untangle): remove with app/controller
export function useLoadAllActions(deps: LoadAllDeps): LoadAllActions {
	return {
		cancelLoadAllRows,
		confirmLoadAll: () => confirmLoadAll(deps),
		requestLoadAll,
	};
}
