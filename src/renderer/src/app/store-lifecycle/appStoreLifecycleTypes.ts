import type {
	AppState,
	BrowseTabState,
	BucketSummary,
	HeadObjectDetails,
	PreviewResult,
	RendererSnapshot,
} from "../../../../shared/types.js";
import type { OptionalConnectionUpdater, OptionalOpeningBucketUpdater } from "../../state/appUiStore.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import type { ObjectDetailsUpdater, ObjectPreviewTarget } from "../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export interface AppStoreSnapshotActions {
	applyConfigSnapshot: (next: RendererSnapshot) => void;
	applyDownloadPreferencesSnapshot: (next: RendererSnapshot) => void;
	applyLayoutState: (state: AppState) => void;
	applyRowSoftCeilingSnapshot: (next: RendererSnapshot) => void;
	applySnapshot: (next: RendererSnapshot) => void;
	applyTabState: (state: AppState) => void;
	applyVerboseLoggingSnapshot: (next: RendererSnapshot) => void;
	isRendererSnapshotMounted: () => boolean;
	latestActiveTab: () => BrowseTabState | undefined;
	latestSnapshot: () => RendererSnapshot | undefined;
}

export interface AppStoreSetters {
	setBucketListNotice: (
		update: BucketListNotice | undefined | ((current: BucketListNotice | undefined) => BucketListNotice | undefined),
	) => void;
	setBuckets: (update: BucketSummary[] | ((current: BucketSummary[]) => BucketSummary[])) => void;
	setDraggingUpload: (update: boolean) => void;
	setInspector: (update: ObjectDetailsUpdater<HeadObjectDetails>) => void;
	setObjectPage: (update: ObjectPageUpdater) => void;
	setOpeningBucket: (update: OptionalOpeningBucketUpdater) => void;
	setPreview: (update: ObjectDetailsUpdater<PreviewResult>) => void;
	setPreviewTarget: (update: ObjectDetailsUpdater<ObjectPreviewTarget>) => void;
	setStartupError: (update: string | undefined) => void;
	setSwitchingConnectionId: (update: OptionalConnectionUpdater) => void;
	setTestingConnectionId: (update: OptionalConnectionUpdater) => void;
}

export interface AppStoreLifecycle extends AppStoreSnapshotActions, AppStoreSetters {}

export interface MutableValueRef<T> {
	current: T;
}
