import type { RefObject } from "react";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowserRequestController } from "../browser/useBrowserRequestController.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";

export interface AppControllerCoreActionRefs {
	tableRef: RefObject<HTMLDivElement | null>;
}

export interface AppControllerCoreActionsOptions {
	api: BuckyApi;
	browserRequests: BrowserRequestController;
	refs: AppControllerCoreActionRefs;
	store: AppStoreLifecycle;
}
