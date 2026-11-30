import {
	cancelPageListRequest,
	prefetchNextPage,
	refreshPrefix,
	setCanceledPageList,
	showStalePrefixRefreshStatus,
} from "./prefixListing.js";
import type { PrefixPageListActions } from "./prefixPageListTypes.js";

const prefixPageListActions: PrefixPageListActions = {
	cancelPageListRequest,
	prefetchNextPage,
	refreshPrefix,
	setCanceledPageList,
	showStalePrefixRefreshStatus,
};

// TRANSITIONAL(untangle): remove with app/controller
export function usePrefixPageListActions(_options?: unknown): PrefixPageListActions {
	return prefixPageListActions;
}
