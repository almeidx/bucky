import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppControllerDomainActionsOptions } from "./appControllerDomainActionTypes.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";
import type { BrowserRequestController } from "../browser/useBrowserRequestController.js";

export function domainOptions(): AppControllerDomainActionsOptions {
  const bucketActions = {
    invalidateBucketListRequest: mockFn(),
    loadBuckets: mockFn(),
    loadBucketsWithVisibleBucket: mockFn(),
  };

  return {
    api: { marker: "api" } as unknown as BuckyApi,
    browserActions: {
      objectDetailsActions: { marker: "object-details-actions" },
      sidebarNavigationActions: { marker: "sidebar-navigation-actions" },
      viewStateActions: { updateActiveTab: mockFn() },
    } as unknown as AppControllerDomainActionsOptions["browserActions"],
    browserRequests: {
      cleanup: { marker: "cleanup" },
      focus: { marker: "focus" },
    } as unknown as BrowserRequestController,
    chromeActions: {
      bucketActions,
    } as unknown as AppControllerDomainActionsOptions["chromeActions"],
    store: {
      applyConfigSnapshot: mockFn(),
      applyDownloadPreferencesSnapshot: mockFn(),
      applySnapshot: mockFn(),
      latestActiveTab: mockFn(),
      latestSnapshot: mockFn(),
      setBucketListNotice: mockFn(),
      setBuckets: mockFn(),
      setDraggingUpload: mockFn(),
      setInspector: mockFn(),
      setObjectPage: mockFn(),
      setPreview: mockFn(),
      setTestingConnectionId: mockFn(),
    } as unknown as AppStoreLifecycle,
  };
}

export function clipboardActions() {
  return {
    copyBucketName: mockAsyncFn(),
    copyInspectorRawKey: mockAsyncFn(),
    copyInspectorS3Uri: mockAsyncFn(),
    copySelection: mockAsyncFn(),
  };
}

export function transferActions() {
  return {
    requestDownload: mockAsyncFn(),
  };
}

function mockFn(): () => void {
  return vi.fn<() => void>();
}

function mockAsyncFn(): () => Promise<void> {
  return vi.fn<() => Promise<void>>(async () => undefined);
}
