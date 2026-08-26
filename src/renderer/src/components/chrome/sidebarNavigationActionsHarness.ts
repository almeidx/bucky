import { vi } from "vitest";
import type { BrowseTabState, BucketSummary, RendererSnapshot } from "../../../../shared/types.js";
import type { OpeningBucketTarget } from "../../state/appUiStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createSidebarNavigationActions } from "./sidebarNavigationActions.js";
import {
  activeTab,
  appState,
  objectPage,
  rendererSnapshot,
} from "./sidebarNavigationActionsTestFixtures.js";
import type {
  BucketListUpdater,
  FocusUpdater,
  SidebarNavigationActionsOptions,
} from "./sidebarNavigationTypes.js";

export type UpdateTab = SidebarNavigationActionsOptions["api"]["updateTab"];

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    latestActiveTab?: () => BrowseTabState | undefined;
    latestSnapshot?: () => RendererSnapshot | undefined;
    updateTab?: UpdateTab;
  } = {},
) {
  const initialTab = "activeTab" in options ? options.activeTab : activeTab();
  let page = objectPage();
  let preview: Parameters<SidebarNavigationActionsOptions["setPreview"]>[0];
  let buckets: BucketSummary[] = [
    { name: "example-backups", status: "verified", manuallyPinned: false },
  ];
  let focusedRowId: string | undefined = "object:api/schema.json";
  let navigationRowId: string | undefined = focusedRowId;
  let openingBucket: OpeningBucketTarget | undefined;
  let selectedIndexAnchor: number | undefined = 1;
  let switchingConnectionId: BrowseTabState["connectionId"];
  let tabActivationRequestId = 0;
  let snapshot = rendererSnapshot(appState(initialTab ? [initialTab] : []));
  const appliedSnapshots: RendererSnapshot[] = [];
  const updateTab =
    options.updateTab ??
    vi.fn<UpdateTab>(async (nextTab) => appState(initialTab ? [nextTab] : [nextTab]));
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => initialTab),
  );
  const latestSnapshot = vi.fn<() => RendererSnapshot | undefined>(
    options.latestSnapshot ?? (() => snapshot),
  );
  const applySnapshot = vi.fn<(next: RendererSnapshot) => void>((next) => {
    snapshot = next;
    appliedSnapshots.push(next);
  });
  const cleanupActions = {
    clearInspectorDetails: vi.fn<() => void>(),
  };
  const directJumpRequests = {
    invalidateDirectJumpRequest: vi.fn<() => void>(),
  };
  const focusActions = {
    setFocusedRowId: vi.fn<(update: FocusUpdater<string>) => void>((update) => {
      focusedRowId = typeof update === "function" ? update(focusedRowId) : update;
    }),
    setNavigationRowId: vi.fn<(update: FocusUpdater<string>) => void>((update) => {
      navigationRowId = typeof update === "function" ? update(navigationRowId) : update;
    }),
    setSelectedIndexAnchor: vi.fn<(update: FocusUpdater<number>) => void>((update) => {
      selectedIndexAnchor = typeof update === "function" ? update(selectedIndexAnchor) : update;
    }),
  };
  const loadAllRequests = {
    invalidateLoadAllRequest: vi.fn<() => void>(),
  };
  const pageListRequests = {
    invalidatePageListRequest: vi.fn<() => void>(),
  };
  const closeContextMenus = vi.fn<() => void>();
  const invalidateBucketListRequest = vi.fn<() => void>();
  const loadBuckets = vi.fn<SidebarNavigationActionsOptions["loadBuckets"]>(async () => undefined);
  const refreshPrefix = vi.fn<SidebarNavigationActionsOptions["refreshPrefix"]>(
    async () => undefined,
  );
  const setBuckets = vi.fn<(update: BucketListUpdater) => void>((update) => {
    buckets = typeof update === "function" ? update(buckets) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const setOpeningBucket = vi.fn<SidebarNavigationActionsOptions["setOpeningBucket"]>((update) => {
    openingBucket = typeof update === "function" ? update(openingBucket) : update;
  });
  const setPreview = vi.fn<SidebarNavigationActionsOptions["setPreview"]>((update) => {
    preview = update;
  });
  const setSwitchingConnectionId = vi.fn<
    SidebarNavigationActionsOptions["setSwitchingConnectionId"]
  >((update) => {
    switchingConnectionId = typeof update === "function" ? update(switchingConnectionId) : update;
  });
  const tabActivationRequests = {
    beginTabActivationRequest: vi.fn<() => number>(() => {
      tabActivationRequestId += 1;
      return tabActivationRequestId;
    }),
    isCurrentTabActivationRequest: vi.fn<(requestId: number) => boolean>(
      (requestId: number) => requestId === tabActivationRequestId,
    ),
  };
  const actions = createSidebarNavigationActions({
    api: { updateTab },
    applySnapshot,
    closeContextMenus,
    cleanupActions,
    directJumpRequests,
    focusActions,
    invalidateBucketListRequest,
    latestActiveTab,
    latestSnapshot,
    loadAllRequests,
    loadBuckets,
    pageListRequests,
    refreshPrefix,
    setBuckets,
    setObjectPage,
    setOpeningBucket,
    setPreview,
    setSwitchingConnectionId,
    showBucketContextMenu: vi.fn<SidebarNavigationActionsOptions["showBucketContextMenu"]>(),
    tabActivationRequests,
  });

  return {
    actions,
    appliedSnapshots,
    get buckets() {
      return buckets;
    },
    cleanupActions,
    closeContextMenus,
    directJumpRequests,
    get focusedRowId() {
      return focusedRowId;
    },
    invalidateBucketListRequest,
    latestActiveTab,
    loadAllRequests,
    loadBuckets,
    get page() {
      return page;
    },
    get openingBucket() {
      return openingBucket;
    },
    pageListRequests,
    get preview() {
      return preview;
    },
    refreshPrefix,
    get selectedIndexAnchor() {
      return selectedIndexAnchor;
    },
    get switchingConnectionId() {
      return switchingConnectionId;
    },
    tabActivationRequests,
    updateTab,
  };
}
