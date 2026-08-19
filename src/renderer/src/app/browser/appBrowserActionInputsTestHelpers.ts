import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, ObjectRow } from "../../../../shared/types.js";
import type { ObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { AppBrowserActions, AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";
import type { BrowserRequestController } from "./useBrowserRequestController.js";
import type { DirectJumpActions } from "../direct-jump/useDirectJumpActions.js";
import type { LoadAllActions } from "../load-all/useLoadAllActions.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";

export interface Projection {
  readonly input: Record<string, unknown>;
  readonly expected: Record<string, unknown>;
}

export function projection<T extends object>(input: T, expected: Partial<T>): Projection {
  return {
    input: input as unknown as Record<string, unknown>,
    expected: expected as unknown as Record<string, unknown>,
  };
}

export function browserOptions(): AppBrowserActionsOptions {
  return {
    api: { marker: "api" } as unknown as BuckyApi,
    browserRequests: {
      cleanup: { marker: "cleanup" },
      directJump: { marker: "direct-jump" },
      focus: { marker: "focus" },
      loadAll: { marker: "load-all" },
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
      setOpeningBucket: mockFn(),
      setPreview: mockFn(),
      setPreviewRequest: mockFn(),
      setSwitchingConnectionId: mockFn(),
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

export function coreActions(): AppBrowserCoreActions {
  return {
    browserNavigationActions: {
      openFolderInNewTab: mockAsyncFn(),
      openRow: mockAsyncFn(),
    } as unknown as AppBrowserCoreActions["browserNavigationActions"],
    directJumpActions: {
      marker: "direct-jump-actions",
    } as unknown as AppBrowserCoreActions["directJumpActions"],
    objectDetailsActions: {
      loadInspector: mockAsyncFn(),
    } as unknown as AppBrowserCoreActions["objectDetailsActions"],
    onTableScroll: mockFn(),
    prefixPageListActions: {
      cancelPageListRequest: mockFn(),
      refreshPrefix: mockAsyncFn(),
    } as unknown as AppBrowserCoreActions["prefixPageListActions"],
    regionAdoptionActions: {
      marker: "region-adoption-actions",
    } as unknown as AppBrowserCoreActions["regionAdoptionActions"],
    tabLifecycleActions: {
      marker: "tab-lifecycle-actions",
    } as unknown as AppBrowserCoreActions["tabLifecycleActions"],
    viewStateActions: {
      updateViewState: mockAsyncFn(),
    } as unknown as AppBrowserCoreActions["viewStateActions"],
  };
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

export function loadAllActions(): Pick<LoadAllActions, "cancelLoadAllRows" | "requestLoadAll"> {
  return {
    cancelLoadAllRows: mockAsyncFn(),
    requestLoadAll: mockAsyncFn(),
  } as unknown as Pick<LoadAllActions, "cancelLoadAllRows" | "requestLoadAll">;
}

export function objectSelectionController(): AppBrowserActions["objectSelection"] {
  return {
    marker: "object-selection",
  } as unknown as AppBrowserActions["objectSelection"];
}

export function tableViewStateActions(): AppBrowserActions["tableViewStateActions"] {
  return {
    requestSort: mockAsyncFn(),
  } as unknown as AppBrowserActions["tableViewStateActions"];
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
