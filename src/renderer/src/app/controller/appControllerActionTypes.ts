import type { RefObject } from "react";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";
import type { BrowserRequestController } from "../browser/useBrowserRequestController.js";

export interface AppControllerActionRefs {
  filterInputRef: RefObject<HTMLInputElement | null>;
  pathInputRef: RefObject<HTMLInputElement | null>;
  tableRef: RefObject<HTMLDivElement | null>;
}

export interface AppControllerActionsOptions {
  api: BuckyApi;
  browserRequests: BrowserRequestController;
  refs: AppControllerActionRefs;
  store: AppStoreLifecycle;
}
