import type { BuckyApi } from "../../../../preload/api.js";
import type { AppBrowserActions } from "../browser/appBrowserActionTypes.js";
import type { AppChromeActions } from "../chrome/useAppChromeActions.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";
import type { BrowserRequestController } from "../browser/useBrowserRequestController.js";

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
