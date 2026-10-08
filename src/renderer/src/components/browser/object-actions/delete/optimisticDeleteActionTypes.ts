import type { BuckyApi } from "../../../../../../preload/api.js";
import type { BrowseTabState, HeadObjectDetails, RendererSnapshot } from "../../../../../../shared/types.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { ObjectDetailsUpdater } from "../../../../state/objectDetailsStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import type { ObjectDetailsActions } from "../../details/useObjectDetailsActions.js";

export type FocusUpdater<T extends number | string> = T | undefined | ((current: T | undefined) => T | undefined);

export type OptimisticDeleteApi = Pick<BuckyApi, "updateTab">;

export interface OptimisticDeleteActionsOptions {
	api: OptimisticDeleteApi;
	applySnapshot: (next: RendererSnapshot) => void;
	clearDeletedPreviewState: ObjectDetailsActions["clearDeletedPreviewState"];
	closeContextMenus: () => void;
	focusActions: {
		setFocusedRowId: (update: FocusUpdater<string>) => void;
		setSelectedIndexAnchor: (update: FocusUpdater<number>) => void;
	};
	latestActiveTab: () => BrowseTabState | undefined;
	latestSnapshot: () => RendererSnapshot | undefined;
	latestPage: () => ObjectPageState;
	setInspector: (update: ObjectDetailsUpdater<HeadObjectDetails>) => void;
	setObjectPage: (update: ObjectPageUpdater) => void;
}

export interface OptimisticDeleteActions {
	applyOptimisticDelete: (source: DialogSource, keys: string[], prefixes: string[]) => Promise<void>;
}
