import type { BuckyApi } from "../../../preload/api.js";
import type { AppBrowserActions } from "./appBrowserActionTypes.js";
import type { AppChromeActions } from "./useAppChromeActions.js";
import type { AppStoreLifecycle } from "./useAppStoreLifecycle.js";
import type { BrowserRequestController } from "./useBrowserRequestController.js";

export interface AppControllerDomainActionsOptions {
  api: BuckyApi;
  browserActions: Pick<
    AppBrowserActions,
    "objectDetailsActions" | "sidebarNavigationActions" | "viewStateActions"
  >;
  browserRequests: BrowserRequestController;
  chromeActions: Pick<AppChromeActions, "bucketActions">;
  store: AppStoreLifecycle;
}
