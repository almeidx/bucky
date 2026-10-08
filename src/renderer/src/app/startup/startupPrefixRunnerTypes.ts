import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";
import type { StartupPageListRequests } from "./startupSnapshotTypes.js";

export type StartupPrefixApi = Pick<BuckyApi, "listPrefix" | "updateTab">;

export interface StartupPrefixRunnerDependencies {
	api: StartupPrefixApi;
	applyTabState: (state: AppState) => void;
	isRowSoftCeilingReached: (loadedCount: number, isTruncated: boolean, ceiling?: number) => boolean;
	latestActiveTab: () => BrowseTabState | undefined;
	openRowSoftCeilingDialog: (loadedCount: number, ceiling?: number) => void;
	pageListRequests: StartupPageListRequests;
	setCanceledPageList: (cancelState: PageListCancelState) => void;
	setDialog: (update: DialogStateUpdater) => void;
	setObjectPage: (update: ObjectPageUpdater) => void;
}
