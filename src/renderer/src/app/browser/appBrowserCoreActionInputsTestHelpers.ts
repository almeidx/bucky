import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, ObjectRow } from "../../../../shared/types.js";
import type { ObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";
import type { BrowserRequestController } from "./useBrowserRequestController.js";
import type { DirectJumpActions } from "../direct-jump/useDirectJumpActions.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";

export function browserOptions(): AppBrowserActionsOptions {
  return {
    api: { marker: "api" } as unknown as BuckyApi,
    browserRequests: {
      cleanup: { marker: "cleanup" },
      directJump: { marker: "direct-jump" },
      focus: { marker: "focus" },
      objectDetails: { marker: "object-details" },
      pageList: { marker: "page-list" },
      tabActivation: { marker: "tab-activation" },
    } as unknown as BrowserRequestController,
    bucketActions: {
      invalidateBucketListRequest: mockFn(),
      loadBuckets: mockAsyncFn(),
      loadBucketsWithVisibleBucket: mockAsyncFn(),
      updateVisibleBucketStatus: mockFn(),
    },
    contextMenuActions: {
      closeContextMenus: mockFn(),
      showBucketContextMenu: mockFn(),
      showContextMenu: mockFn(),
      showWorkspaceContextMenu: mockFn(),
    },
    refs: {
      tableRef: { current: null },
    },
    regionPromptActions: {
      promptForRegionAdoption: mockBooleanFn(),
    },
    rowSoftCeilingActions: {
      isRowSoftCeilingReached: mockBooleanFn(),
      openRowSoftCeilingDialog: mockFn(),
    },
    setters: {
      setBuckets: mockFn(),
      setDialog: mockFn(),
      setInspector: mockFn(),
      setObjectPage: mockFn(),
      setPreview: mockFn(),
      setPreviewRequest: mockFn(),
    } as unknown as AppBrowserActionsOptions["setters"],
    snapshotActions: {
      applyConfigSnapshot: mockFn(),
      applySnapshot: mockFn(),
      applyTabState: mockFn(),
      latestActiveTab: mockFn(),
      latestSnapshot: mockFn(),
    } as unknown as AppStoreLifecycle,
  };
}

export function activeTab(): BrowseTabState {
  return {
    id: "tab-1",
    connectionId: "connection-1",
    bucket: "example-backups",
  } as BrowseTabState;
}

export function prefixActions(): PrefixPageListActions {
  return {
    cancelPageListRequest: mockFn(),
    prefetchNextPage: mockAsyncFn(),
    refreshPrefix: mockAsyncFn(),
  } as unknown as PrefixPageListActions;
}

export function objectDetailsActions(): ObjectDetailsActions {
  return {
    loadInspector: mockAsyncFn(),
    loadObjectDetailsForLocation: mockAsyncFn(),
  } as unknown as ObjectDetailsActions;
}

export function directJumpActions(): DirectJumpActions {
  return {
    jumpPathFromTab: mockFn(),
  } as unknown as DirectJumpActions;
}

export function objectPage(): ObjectPageState {
  return {
    rows: [objectRow("object:api/schema.json")],
    isTruncated: true,
    loading: false,
    status: "Ready.",
    fullyLoaded: false,
  };
}

function objectRow(id: string): ObjectRow {
  const key = id.replace(/^object:/, "");
  return {
    id,
    type: "object",
    key,
    displayName: key.split("/").at(-1) ?? key,
  };
}

function mockFn(): () => void {
  return vi.fn<() => void>();
}

function mockBooleanFn(): () => boolean {
  return vi.fn<() => boolean>(() => false);
}

function mockAsyncFn(): () => Promise<void> {
  return vi.fn<() => Promise<void>>(async () => undefined);
}
