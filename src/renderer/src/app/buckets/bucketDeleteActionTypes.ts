import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, BucketSummary, PreviewResult, RendererSnapshot } from "../../../../shared/types.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectDetailsUpdater } from "../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export type BucketListUpdater = BucketSummary[] | ((current: BucketSummary[]) => BucketSummary[]);

export interface BucketDeleteActionsOptions {
	api: Pick<BuckyApi, "deleteBucket" | "updateConnection" | "updateTab">;
	latestDialog: () => DialogState;
	applyConfigSnapshot: (next: RendererSnapshot) => void;
	applySnapshot: (next: RendererSnapshot) => void;
	closeContextMenus: () => void;
	cleanupActions: {
		clearInspectorDetails: () => void;
	};
	focusActions: {
		setFocusedRowId: (update: string | undefined) => void;
		setNavigationRowId: (update: string | undefined) => void;
		setSelectedIndexAnchor: (update: number | undefined) => void;
	};
	invalidateBucketListRequest: () => void;
	latestActiveTab: () => BrowseTabState | undefined;
	latestSnapshot: () => RendererSnapshot | undefined;
	setBucketListNotice: (update: BucketListNotice | undefined) => void;
	setBuckets: (update: BucketListUpdater) => void;
	setDialog: (update: DialogStateUpdater) => void;
	setObjectPage: (update: ObjectPageUpdater) => void;
	setPreview: (update: ObjectDetailsUpdater<PreviewResult>) => void;
}

export interface BucketDeleteActions {
	confirmDeleteBucket: () => Promise<void>;
	requestDeleteBucket: (bucket: BucketSummary, source: ConnectionDialogSource) => void;
}
