import type { BrowseTabState, BucketSummary, NormalizedError } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";

export interface RegionRetryOptions {
	regionAdoptionAttempted?: boolean;
	restoreSelection?: boolean;
	source?: DialogSource;
	staleStatus?: string;
}

/**
 * What prefix listing still receives from features that are not module
 * functions yet: the row soft ceiling (components/dialogs) and the bucket
 * status update (buckets).
 */
export interface PrefixListingDeps {
	isRowSoftCeilingReached: (loadedCount: number, isTruncated: boolean) => boolean;
	openRowSoftCeilingDialog: (loadedCount: number) => void;
	updateVisibleBucketStatus: (bucketName: string, status: BucketSummary["status"], error?: NormalizedError) => void;
}

// TRANSITIONAL(untangle): remove with app/controller
export type PrefixPageListActionsOptions = PrefixListingDeps;

// TRANSITIONAL(untangle): remove with app/controller
export interface PrefixPageListActions {
	cancelPageListRequest: () => void;
	prefetchNextPage: () => Promise<void>;
	refreshPrefix: (tab: BrowseTabState, options?: RegionRetryOptions) => Promise<void>;
	setCanceledPageList: (cancelState: PageListCancelState) => void;
	showStalePrefixRefreshStatus: (options: RegionRetryOptions) => boolean;
}
