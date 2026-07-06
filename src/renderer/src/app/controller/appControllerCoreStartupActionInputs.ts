import { setDialog } from "../../state/dialogStore.js";
import { setReports, setTransfers } from "../../state/transferActivityStore.js";
import type { AppBrowserActions } from "../browser/appBrowserActionTypes.js";
import type { AppControllerCoreActionsOptions } from "./appControllerCoreActionTypes.js";
import type { StartupSnapshotActionsOptions } from "../startup/startupSnapshotTypes.js";
import type { AppChromeActions } from "../chrome/useAppChromeActions.js";

export type AppControllerCoreStartupRootOptions = Pick<
  AppControllerCoreActionsOptions,
  "api" | "browserRequests" | "store"
>;

export function buildCoreStartupSnapshotActionsOptions(
  { api, browserRequests, store }: AppControllerCoreStartupRootOptions,
  chromeActions: AppChromeActions,
  browserActions: AppBrowserActions,
): StartupSnapshotActionsOptions {
  const {
    bucketActions: { loadBuckets, loadBucketsWithVisibleBucket },
    rowSoftCeilingActions: { isRowSoftCeilingReached, openRowSoftCeilingDialog },
  } = chromeActions;
  const { setCanceledPageList } = browserActions.prefixPageListActions;

  return {
    api,
    applySnapshot: store.applySnapshot,
    applyTabState: store.applyTabState,
    isAppMounted: store.isRendererSnapshotMounted,
    isRowSoftCeilingReached,
    latestActiveTab: store.latestActiveTab,
    loadBuckets,
    loadBucketsWithVisibleBucket,
    openRowSoftCeilingDialog,
    pageListRequests: browserRequests.pageList,
    setCanceledPageList,
    setDialog,
    setObjectPage: store.setObjectPage,
    setReports,
    setStartupError: store.setStartupError,
    setTransfers,
  };
}
