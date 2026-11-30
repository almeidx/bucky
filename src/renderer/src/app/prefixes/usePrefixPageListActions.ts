import {
	cancelPageListRequest,
	prefetchNextPage,
	refreshPrefix,
	setCanceledPageList,
	showStalePrefixRefreshStatus,
} from "./prefixListing.js";
import type { PrefixListingDeps, PrefixPageListActions } from "./prefixPageListTypes.js";

const depsByRefreshPrefix = new WeakMap<PrefixPageListActions["refreshPrefix"], PrefixListingDeps>();

// TRANSITIONAL(untangle): remove with app/controller
export function usePrefixPageListActions(deps: PrefixListingDeps): PrefixPageListActions {
	const actions: PrefixPageListActions = {
		cancelPageListRequest,
		prefetchNextPage: () => prefetchNextPage(deps),
		refreshPrefix: (tab, options) => refreshPrefix(deps, tab, options),
		setCanceledPageList,
		showStalePrefixRefreshStatus,
	};
	depsByRefreshPrefix.set(actions.refreshPrefix, deps);
	return actions;
}

// TRANSITIONAL(untangle): remove with app/controller. The controller hands region
// adoption the bound `refreshPrefix` rather than the deps it was bound with.
export function prefixListingDepsOf(refreshPrefix: PrefixPageListActions["refreshPrefix"]): PrefixListingDeps {
	const deps = depsByRefreshPrefix.get(refreshPrefix);
	if (!deps) {
		throw new Error("refreshPrefix does not come from usePrefixPageListActions.");
	}
	return deps;
}
