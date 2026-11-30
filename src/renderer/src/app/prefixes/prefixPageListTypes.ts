import type { BrowseTabState } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";

export interface RegionRetryOptions {
	regionAdoptionAttempted?: boolean;
	restoreSelection?: boolean;
	source?: DialogSource;
	staleStatus?: string;
}

// TRANSITIONAL(untangle): remove with app/controller
export type PrefixPageListActionsOptions = unknown;

// TRANSITIONAL(untangle): remove with app/controller
export interface PrefixPageListActions {
	cancelPageListRequest: () => void;
	prefetchNextPage: () => Promise<void>;
	refreshPrefix: (tab: BrowseTabState, options?: RegionRetryOptions) => Promise<void>;
	setCanceledPageList: (cancelState: PageListCancelState) => void;
	showStalePrefixRefreshStatus: (options: RegionRetryOptions) => boolean;
}
