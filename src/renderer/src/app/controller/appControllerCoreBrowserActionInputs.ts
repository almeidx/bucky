import {
  closeContextMenus,
  showBucketContextMenu,
  showContextMenu,
  showWorkspaceContextMenu,
} from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import { setPreviewRequest } from "../../state/requestLifecycleStore.js";
import type { AppBrowserActionsOptions } from "../browser/appBrowserActionTypes.js";
import type { AppControllerCoreActionsOptions } from "./appControllerCoreActionTypes.js";
import type { AppChromeActions } from "../chrome/useAppChromeActions.js";

export function buildCoreBrowserActionsOptions(
  { api, browserRequests, refs, store }: AppControllerCoreActionsOptions,
  chromeActions: AppChromeActions,
): AppBrowserActionsOptions {
  const {
    bucketActions: {
      invalidateBucketListRequest,
      loadBuckets,
      loadBucketsWithVisibleBucket,
      updateVisibleBucketStatus,
    },
    regionPromptActions,
    rowSoftCeilingActions: { isRowSoftCeilingReached, openRowSoftCeilingDialog },
  } = chromeActions;

  return {
    api,
    browserRequests,
    bucketActions: {
      invalidateBucketListRequest,
      loadBuckets,
      loadBucketsWithVisibleBucket,
      updateVisibleBucketStatus,
    },
    contextMenuActions: {
      closeContextMenus,
      showBucketContextMenu,
      showContextMenu,
      showWorkspaceContextMenu,
    },
    refs: { tableRef: refs.tableRef },
    regionPromptActions,
    rowSoftCeilingActions: {
      isRowSoftCeilingReached,
      openRowSoftCeilingDialog,
    },
    setters: {
      setBuckets: store.setBuckets,
      setDialog,
      setInspector: store.setInspector,
      setObjectPage: store.setObjectPage,
      setOpeningBucket: store.setOpeningBucket,
      setPreview: store.setPreview,
      setPreviewTarget: store.setPreviewTarget,
      setPreviewRequest,
      setSwitchingConnectionId: store.setSwitchingConnectionId,
    },
    snapshotActions: {
      applyConfigSnapshot: store.applyConfigSnapshot,
      applySnapshot: store.applySnapshot,
      applyTabState: store.applyTabState,
      latestActiveTab: store.latestActiveTab,
      latestSnapshot: store.latestSnapshot,
    },
  };
}
