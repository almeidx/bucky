import { useEffect } from "react";
import { beginAppSession, endAppSession, isAppSessionActive } from "../../state/appSession.js";
import {
	setDraggingUpload,
	setOpeningBucket,
	setStartupError,
	setSwitchingConnectionId,
	setTestingConnectionId,
} from "../../state/appUiStore.js";
import { setBucketListNotice, setBuckets } from "../../state/bucketListStore.js";
import { setInspector, setPreview, setPreviewTarget } from "../../state/objectDetailsStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import {
	applyConfigSnapshot,
	applyDownloadPreferencesSnapshot,
	applyLayoutState,
	applyRowSoftCeilingSnapshot,
	applyTabState,
	applyVerboseLoggingSnapshot,
	getRendererActiveTab,
	getRendererSnapshot,
	setRendererSnapshot,
} from "../../state/rendererSnapshotStore.js";
import type { AppStoreLifecycle } from "./appStoreLifecycleTypes.js";
export type { AppStoreLifecycle, AppStoreSetters, AppStoreSnapshotActions } from "./appStoreLifecycleTypes.js";

// Transitional: the store functions are importable directly; this object only
// feeds the controller's option builders until they are removed.
const lifecycle: AppStoreLifecycle = {
	applyConfigSnapshot,
	applyDownloadPreferencesSnapshot,
	applyLayoutState,
	applyRowSoftCeilingSnapshot,
	applySnapshot: setRendererSnapshot,
	applyTabState,
	applyVerboseLoggingSnapshot,
	isRendererSnapshotMounted: isAppSessionActive,
	latestActiveTab: getRendererActiveTab,
	latestSnapshot: getRendererSnapshot,
	setBucketListNotice,
	setBuckets,
	setDraggingUpload,
	setInspector,
	setObjectPage,
	setOpeningBucket,
	setPreview,
	setPreviewTarget,
	setStartupError,
	setSwitchingConnectionId,
	setTestingConnectionId,
};

export function useAppStoreLifecycle(): AppStoreLifecycle {
	useEffect(() => {
		beginAppSession();
		return endAppSession;
	}, []);

	return lifecycle;
}
