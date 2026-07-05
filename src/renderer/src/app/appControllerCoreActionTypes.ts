import type { RefObject } from "react";
import type { BuckyApi } from "../../../preload/api.js";
import type { AppStoreLifecycle } from "./useAppStoreLifecycle.js";
import type { BrowserRequestController } from "./useBrowserRequestController.js";

export interface AppControllerCoreActionRefs {
  tableRef: RefObject<HTMLDivElement | null>;
}

export interface AppControllerCoreActionsOptions {
  api: BuckyApi;
  browserRequests: BrowserRequestController;
  refs: AppControllerCoreActionRefs;
  store: AppStoreLifecycle;
}
