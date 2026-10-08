import type { MouseEvent } from "react";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
	BrowseTabState,
	BucketSummary,
	ConnectionId,
	PreviewResult,
	RendererSnapshot,
} from "../../../../shared/types.js";
import type { RegionRetryOptions } from "../../app/prefixes/prefixPageListTypes.js";
import type { OptionalOpeningBucketUpdater } from "../../state/appUiStore.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { ObjectDetailsUpdater } from "../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export type TabLifecycleBucketListUpdater = BucketSummary[] | ((current: BucketSummary[]) => BucketSummary[]);

export type TabLifecycleFocusUpdater<T extends number | string> =
	| T
	| undefined
	| ((current: T | undefined) => T | undefined);

export interface TabLifecycleTabActivationRequests {
	beginTabActivationRequest: () => number;
	isCurrentTabActivationRequest: (requestId: number) => boolean;
}

export interface TabLifecycleActionsOptions {
	api: Pick<BuckyApi, "closeTab" | "updateTab">;
	applySnapshot: (next: RendererSnapshot) => void;
	closeContextMenus: () => void;
	cleanupActions: {
		clearBrowserSelection: () => void;
		clearInspectorDetails: () => void;
	};
	focusActions: {
		setFocusedRowId: (update: TabLifecycleFocusUpdater<string>) => void;
		setNavigationRowId: (update: TabLifecycleFocusUpdater<string>) => void;
		setSelectedIndexAnchor: (update: TabLifecycleFocusUpdater<number>) => void;
	};
	invalidateBucketListRequest: () => void;
	latestActiveTab: () => BrowseTabState | undefined;
	latestSnapshot: () => RendererSnapshot | undefined;
	loadBuckets: (
		connectionId: ConnectionId,
		options?: { preserveOnError?: boolean; source?: ConnectionDialogSource },
	) => Promise<void>;
	refreshPrefix: (tab: BrowseTabState, options?: RegionRetryOptions) => Promise<void>;
	setBuckets: (update: TabLifecycleBucketListUpdater) => void;
	setObjectPage: (update: ObjectPageUpdater) => void;
	setOpeningBucket: (update: OptionalOpeningBucketUpdater) => void;
	setPreview: (update: ObjectDetailsUpdater<PreviewResult>) => void;
	tabActivationRequests: TabLifecycleTabActivationRequests;
}

export interface TabLifecycleActions {
	activateTab: (tab: BrowseTabState) => Promise<void>;
	closeActiveTab: () => Promise<void>;
	closeTab: (tabToClose: BrowseTabState) => Promise<void>;
	closeTabFromAuxClick: (tabToClose: BrowseTabState, event: MouseEvent) => void;
	creatingNewTab: boolean;
	openNewTab: () => Promise<void>;
}

export const STALE_TAB_ACTIVATION_STATUS = "Tab activation changed. Select the tab again to load it.";
export const STALE_TAB_LIFECYCLE_STATUS = "Tab context changed. Repeat the tab action to continue.";
