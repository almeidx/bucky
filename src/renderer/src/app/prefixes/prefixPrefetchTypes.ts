import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, BucketSummary, NormalizedError } from "../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";
import type { RegionRetryOptions } from "./prefixPageListTypes.js";

export interface PrefixPrefetchPageListRequests {
	beginPageListRequest: (kind: PageListCancelState["kind"]) => PageListCancelState;
	finishPageListRequest: (cancelState: PageListCancelState) => void;
	isCurrentPageListRequest: (cancelState: PageListCancelState) => boolean;
	isPrefetchContinuationActive: (continuationToken: string) => boolean;
	setPrefetchContinuation: (continuationToken: string | undefined) => void;
}

export interface PrefixPrefetchActionsOptions {
	api: Pick<BuckyApi, "listPrefix">;
	isRowSoftCeilingReached: (loadedCount: number, isTruncated: boolean) => boolean;
	latestActiveTab: () => BrowseTabState | undefined;
	latestPage: () => ObjectPageState;
	openRowSoftCeilingDialog: (loadedCount: number) => void;
	pageListRequests: PrefixPrefetchPageListRequests;
	setCanceledPageList: (cancelState: PageListCancelState) => void;
	setObjectPage: (update: ObjectPageUpdater) => void;
	showStalePrefixRefreshStatus: (options: RegionRetryOptions) => boolean;
	updateVisibleBucketStatus: (bucketName: string, status: BucketSummary["status"], error?: NormalizedError) => void;
}

export interface PrefixPrefetchActions {
	prefetchNextPage: () => Promise<void>;
}

export type PrefixPrefetchTab = BrowseTabState & {
	bucket: NonNullable<BrowseTabState["bucket"]>;
	connectionId: NonNullable<BrowseTabState["connectionId"]>;
};

export interface PrefixPrefetchResultHandlerOptions {
	cancelState: PageListCancelState;
	options: PrefixPrefetchActionsOptions;
	prefetchOptions: RegionRetryOptions;
	tab: PrefixPrefetchTab;
}
