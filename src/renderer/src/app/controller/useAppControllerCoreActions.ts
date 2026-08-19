import { setDialog } from "../../state/dialogStore.js";
import { setReports, setTransfers } from "../../state/transferActivityStore.js";
import {
  type AppBrowserActions,
  type AppBrowserActionsOptions,
} from "../browser/appBrowserActionTypes.js";
import { useAppBrowserCoreActions } from "../browser/useAppBrowserCoreActions.js";
import { useAppBrowserWorkspaceActions } from "../browser/useAppBrowserWorkspaceActions.js";
import { type AppChromeActionsOptions } from "../chrome/appChromeActionTypes.js";
import { type AppChromeActions, useAppChromeActions } from "../chrome/useAppChromeActions.js";
import { type StartupSnapshotActionsOptions } from "../startup/startupSnapshotTypes.js";
import { useStartupSnapshotActions } from "../startup/useStartupSnapshotActions.js";
import { type AppControllerCoreActionsOptions } from "./appControllerCoreActionTypes.js";
import { buildCoreBrowserActionsOptions } from "./appControllerCoreBrowserActionInputs.js";
export type {
  AppBrowserActions,
  AppBrowserActionsOptions,
} from "../browser/appBrowserActionTypes.js";

export interface AppControllerCoreActions {
  browserActions: AppBrowserActions;
  chromeActions: AppChromeActions;
  loadInitialSnapshot(): Promise<void>;
}

export function useAppControllerCoreActions({
  api,
  browserRequests,
  refs,
  store,
}: AppControllerCoreActionsOptions): AppControllerCoreActions {
  const options = { api, browserRequests, refs, store };
  const chromeActions = useAppChromeActions(
    buildCoreChromeActionsOptions({
      api,
      browserRequests,
      refs,
      store,
    }),
  );
  const browserActions = useAppBrowserActions(
    buildCoreBrowserActionsOptions(options, chromeActions),
  );
  const { loadInitialSnapshot } = useStartupSnapshotActions(
    buildCoreStartupSnapshotActionsOptions(
      { api, browserRequests, store },
      chromeActions,
      browserActions,
    ),
  );

  return {
    browserActions,
    chromeActions,
    loadInitialSnapshot,
  };
}

export function useAppBrowserActions(options: AppBrowserActionsOptions): AppBrowserActions {
  const coreActions = useAppBrowserCoreActions(options);
  const workspaceActions = useAppBrowserWorkspaceActions(options, coreActions);
  const {
    browserNavigationActions,
    directJumpActions,
    objectDetailsActions,
    prefixPageListActions,
    regionAdoptionActions,
    tabLifecycleActions,
    viewStateActions,
  } = coreActions;
  const {
    browserPanelActions,
    loadAllActions,
    objectSelection,
    sidebarNavigationActions,
    tableViewStateActions,
  } = workspaceActions;

  return {
    browserNavigationActions,
    browserPanelActions,
    directJumpActions,
    loadAllActions,
    objectDetailsActions,
    objectSelection,
    prefixPageListActions,
    regionAdoptionActions,
    sidebarNavigationActions,
    tabLifecycleActions,
    tableViewStateActions,
    viewStateActions,
  };
}

export type AppControllerCoreChromeRootOptions = Pick<
  AppControllerCoreActionsOptions,
  "api" | "browserRequests" | "store" | "refs"
>;

export function buildCoreChromeActionsOptions({
  api,
  browserRequests,
  refs,
  store,
}: AppControllerCoreChromeRootOptions): AppChromeActionsOptions {
  return {
    api,
    browserRequests: {
      bucketList: browserRequests.bucketList,
    },
    refs: { tableRef: refs.tableRef },
    setters: {
      setBucketListNotice: store.setBucketListNotice,
      setBuckets: store.setBuckets,
      setDialog,
      setObjectPage: store.setObjectPage,
    },
    snapshotActions: {
      applyLayoutState: store.applyLayoutState,
      applyRowSoftCeilingSnapshot: store.applyRowSoftCeilingSnapshot,
      applyVerboseLoggingSnapshot: store.applyVerboseLoggingSnapshot,
      latestActiveTab: store.latestActiveTab,
    },
  };
}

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
