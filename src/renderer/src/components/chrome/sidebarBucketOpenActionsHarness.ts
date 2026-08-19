import { vi } from "vitest";
import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type { BucketContextMenuState } from "../../state/contextMenuStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createSidebarBucketOpenActions,
  type SidebarBucketOpenActionOptions,
  type SidebarBucketOpenApi,
} from "./sidebarBucketOpenActions.js";
import {
  activeTab,
  appState,
  objectPage,
  rendererSnapshot,
} from "./sidebarBucketOpenActionsTestFixtures.js";

export type UpdateTab = SidebarBucketOpenApi["updateTab"];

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
  let tabActivationRequestId = 0;
  let snapshot = rendererSnapshot(appState(initialTab ? [initialTab] : []));
  const appliedSnapshots: RendererSnapshot[] = [];
  const updateTab =
    options.updateTab ??
    vi.fn<UpdateTab>(async (nextTab) =>
      appState(initialTab ? [initialTab, nextTab] : [nextTab], nextTab.id),
    );
  const api = { updateTab };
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
  const clearSidebarNavigationState = vi.fn<() => void>();
  const directJumpRequests = {
    invalidateDirectJumpRequest: vi.fn<() => void>(),
  };
  const loadAllRequests = {
    invalidateLoadAllRequest: vi.fn<() => void>(),
  };
  const pageListRequests = {
    invalidatePageListRequest: vi.fn<() => void>(),
  };
  const tabActivationRequests = {
    beginTabActivationRequest: vi.fn<() => number>(() => {
      tabActivationRequestId += 1;
      return tabActivationRequestId;
    }),
    isCurrentTabActivationRequest: vi.fn<(requestId: number) => boolean>(
      (requestId) => requestId === tabActivationRequestId,
    ),
  };
  const refreshPrefix = vi.fn<SidebarBucketOpenActionOptions["refreshPrefix"]>(
    async () => undefined,
  );
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const showBucketContextMenu = vi.fn<(menu: BucketContextMenuState) => void>();
  const actions = createSidebarBucketOpenActions({
    activeTab: initialTab,
    api,
    applySnapshot,
    clearSidebarNavigationState,
    directJumpRequests,
    latestActiveTab,
    latestSnapshot,
    loadAllRequests,
    pageListRequests,
    tabActivationRequests,
    refreshPrefix,
    setObjectPage,
    showBucketContextMenu,
  });

  return {
    actions,
    api,
    appliedSnapshots,
    clearSidebarNavigationState,
    directJumpRequests,
    loadAllRequests,
    pageListRequests,
    get page() {
      return page;
    },
    refreshPrefix,
    showBucketContextMenu,
    tabActivationRequests,
  };
}
