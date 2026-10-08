import type { MouseEvent } from "react";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
	BrowseTabState,
	BucketSummary,
	ConnectionId,
	PreviewResult,
	RendererSnapshot,
} from "../../../../shared/types.js";
import type { OptionalOpeningBucketUpdater } from "../../state/appUiStore.js";
import type { BucketContextMenuState } from "../../state/contextMenuStore.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export type BucketListUpdater = BucketSummary[] | ((current: BucketSummary[]) => BucketSummary[]);
export type FocusUpdater<T extends number | string> = T | undefined | ((current: T | undefined) => T | undefined);

export interface BucketSelectionOptions {
	onAccepted?: () => void;
}

export interface SidebarNavigationActionsOptions {
	api: Pick<BuckyApi, "updateTab">;
	applySnapshot: (next: RendererSnapshot) => void;
	closeContextMenus: () => void;
	cleanupActions: {
		clearInspectorDetails: () => void;
	};
	directJumpRequests: {
		invalidateDirectJumpRequest: () => void;
	};
	focusActions: {
		setFocusedRowId: (update: FocusUpdater<string>) => void;
		setNavigationRowId: (update: FocusUpdater<string>) => void;
		setSelectedIndexAnchor: (update: FocusUpdater<number>) => void;
	};
	invalidateBucketListRequest: () => void;
	latestActiveTab: () => BrowseTabState | undefined;
	latestSnapshot: () => RendererSnapshot | undefined;
	loadAllRequests: {
		invalidateLoadAllRequest: () => void;
	};
	loadBuckets: (
		connectionId: ConnectionId,
		options?: { preserveOnError?: boolean; source?: ConnectionDialogSource },
	) => Promise<void>;
	pageListRequests: {
		invalidatePageListRequest: () => void;
	};
	tabActivationRequests: {
		beginTabActivationRequest: () => number;
		isCurrentTabActivationRequest: (requestId: number) => boolean;
	};
	refreshPrefix: (tab: BrowseTabState) => Promise<void>;
	setBuckets: (update: BucketListUpdater) => void;
	setObjectPage: (update: ObjectPageUpdater) => void;
	setOpeningBucket: (update: OptionalOpeningBucketUpdater) => void;
	setPreview: (update: PreviewResult | undefined) => void;
	setSwitchingConnectionId: (
		update: ConnectionId | undefined | ((current: ConnectionId | undefined) => ConnectionId | undefined),
	) => void;
	showBucketContextMenu: (menu: BucketContextMenuState) => void;
}

export interface SidebarNavigationActions {
	chooseBucket: (bucket: string, options?: BucketSelectionOptions) => Promise<void>;
	openBucketContextMenu: (bucket: BucketSummary, event: MouseEvent) => void;
	openBucketFromAuxClick: (bucket: string, event: MouseEvent) => void;
	openBucketInNewTab: (bucket: string) => Promise<void>;
	selectConnection: (connectionId: ConnectionId) => Promise<void>;
}
