import type { RefObject } from "react";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";
import type { BrowserRequestController } from "../browser/useBrowserRequestController.js";

export interface AppControllerCoreActionRefs {
  tableRef: RefObject<HTMLDivElement | null>;
}

export interface AppControllerCoreActionsOptions {
  api: BuckyApi;
  browserRequests: BrowserRequestController;
  refs: AppControllerCoreActionRefs;
  store: AppStoreLifecycle;
}
