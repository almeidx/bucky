import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { BrowserCleanupActions } from "../../components/browser/cleanup/useBrowserCleanupActions.js";
import type { ViewStateActions } from "../../components/browser/view-state/useViewStateActions.js";
import type { SidebarActions } from "../../components/chrome/useSidebarActions.js";
import type { SidebarNavigationActions } from "../../components/chrome/useSidebarNavigationActions.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { BucketListActions } from "../buckets/useBucketListActions.js";
import type { ConnectionCommandActions } from "./useConnectionCommandActions.js";
import type { ConnectionEditorActions } from "./useConnectionEditorActions.js";
import type { ConnectionImportActions } from "./useConnectionImportActions.js";
import type { ConnectionRemovalActions } from "./useConnectionRemovalActions.js";
import type { ManualBucketActions } from "../buckets/useManualBucketActions.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";

export interface AppConnectionActionsOptions {
  api: BuckyApi;
  bucketActions: Pick<
    BucketListActions,
    "invalidateBucketListRequest" | "loadBuckets" | "loadBucketsWithVisibleBucket"
  >;
  cleanupActions: Pick<BrowserCleanupActions, "clearBrowserSelection">;
  setters: Pick<AppStoreLifecycle, "setBuckets" | "setObjectPage" | "setTestingConnectionId"> & {
    setBucketListNotice(update: BucketListNotice | undefined): void;
    setDialog(update: DialogStateUpdater): void;
  };
  sidebarNavigationActions: SidebarNavigationActions;
  snapshotActions: Pick<
    AppStoreLifecycle,
    "applyConfigSnapshot" | "applySnapshot" | "latestActiveTab" | "latestSnapshot"
  >;
  viewActions: Pick<ViewStateActions, "updateActiveTab">;
}

export interface AppConnectionActionBuilderOptions extends AppConnectionActionsOptions {
  activeTab?: BrowseTabState;
  latestDialog(): DialogState;
}

export interface AppConnectionActions {
  commandActions: ConnectionCommandActions;
  editorActions: ConnectionEditorActions;
  importActions: ConnectionImportActions;
  manualBucketActions: ManualBucketActions;
  removalActions: ConnectionRemovalActions;
  sidebarActions: SidebarActions;
}
