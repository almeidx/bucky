import { loadInitialSnapshot, useStartupSnapshotListeners } from "./startup.js";

const startupSnapshotActions = { loadInitialSnapshot };

// TRANSITIONAL(untangle): remove with app/controller
export function useStartupSnapshotActions(_options?: unknown): typeof startupSnapshotActions {
	useStartupSnapshotListeners();
	return startupSnapshotActions;
}
