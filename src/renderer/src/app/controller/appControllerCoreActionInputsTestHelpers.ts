import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppBrowserActions } from "../browser/appBrowserActionTypes.js";
import type { AppControllerCoreActionsOptions } from "./appControllerCoreActionTypes.js";
import type { AppChromeActions } from "../chrome/useAppChromeActions.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";
import type { BrowserRequestController } from "../browser/useBrowserRequestController.js";

export function coreOptions(): AppControllerCoreActionsOptions {
  return {
    api: { marker: "api" } as unknown as BuckyApi,
    browserRequests: {
      bucketList: { marker: "bucket-list-requests" },
      pageList: { marker: "page-list-requests" },
    } as unknown as BrowserRequestController,
    refs: {
      tableRef: { current: null },
    },
    store: {
      applyConfigSnapshot: mockFn(),
      applyLayoutState: mockFn(),
      applyRowSoftCeilingSnapshot: mockFn(),
      applySnapshot: mockFn(),
      applyTabState: mockFn(),
      applyVerboseLoggingSnapshot: mockFn(),
      isRendererSnapshotMounted: mockBooleanFn(),
      latestActiveTab: mockFn(),
      latestSnapshot: mockFn(),
      setBucketListNotice: mockFn(),
      setBuckets: mockFn(),
      setInspector: mockFn(),
      setObjectPage: mockFn(),
      setOpeningBucket: mockFn(),
      setPreview: mockFn(),
      setStartupError: mockFn(),
    } as unknown as AppStoreLifecycle,
  };
}

export function appChromeActions(): AppChromeActions {
  return {
    bucketActions: {
      invalidateBucketListRequest: mockFn(),
      loadBuckets: mockAsyncFn(),
      loadBucketsWithVisibleBucket: mockAsyncFn(),
      updateVisibleBucketStatus: mockFn(),
    },
    diagnosticsActions: { marker: "diagnostics-actions" },
    layoutActions: { marker: "layout-actions" },
    regionPromptActions: { marker: "region-prompt-actions" },
    rowSoftCeilingActions: {
      isRowSoftCeilingReached: mockBooleanFn(),
      openRowSoftCeilingDialog: mockFn(),
    },
  } as unknown as AppChromeActions;
}

export function appBrowserActions(): AppBrowserActions {
  return {
    prefixPageListActions: {
      setCanceledPageList: mockFn(),
    },
  } as unknown as AppBrowserActions;
}

function mockFn(): () => void {
  return vi.fn<() => void>();
}

function mockAsyncFn(): () => Promise<void> {
  return vi.fn<() => Promise<void>>(async () => undefined);
}

function mockBooleanFn(): () => boolean {
  return vi.fn<() => boolean>(() => true);
}
