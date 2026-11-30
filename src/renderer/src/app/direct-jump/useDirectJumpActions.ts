import type { BrowseTabState } from "../../../../shared/types.js";
import { type DirectJumpDeps, type DirectJumpRetryOptions, jumpPath, jumpPathFromTab } from "./directJump.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface DirectJumpActions {
	jumpPath: (path: string, options?: DirectJumpRetryOptions) => Promise<void>;
	jumpPathFromTab: (tab: BrowseTabState, path: string, options?: DirectJumpRetryOptions) => Promise<void>;
}

const depsByJumpPathFromTab = new WeakMap<DirectJumpActions["jumpPathFromTab"], DirectJumpDeps>();

// TRANSITIONAL(untangle): remove with app/controller
export function useDirectJumpActions(deps: DirectJumpDeps): DirectJumpActions {
	const actions: DirectJumpActions = {
		jumpPath: (path, options) => jumpPath(deps, path, options),
		jumpPathFromTab: (tab, path, options) => jumpPathFromTab(deps, tab, path, options),
	};
	depsByJumpPathFromTab.set(actions.jumpPathFromTab, deps);
	return actions;
}

// TRANSITIONAL(untangle): remove with app/controller. The controller hands region
// adoption the bound `jumpPathFromTab` rather than the deps it was bound with.
export function directJumpDepsOf(jumpPathFromTab: DirectJumpActions["jumpPathFromTab"]): DirectJumpDeps {
	const deps = depsByJumpPathFromTab.get(jumpPathFromTab);
	if (!deps) {
		throw new Error("jumpPathFromTab does not come from useDirectJumpActions.");
	}
	return deps;
}
