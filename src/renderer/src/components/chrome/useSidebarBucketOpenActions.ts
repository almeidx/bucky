import { type MouseEvent } from "react";
import {
  type BrowseTabState,
  type BucketSummary,
  type RendererSnapshot,
} from "../../../../shared/types.js";
import { type BucketContextMenuState } from "../../state/contextMenuStore.js";
import { type ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createSidebarBucketOpenActions,
  type SidebarBucketOpenActions as SidebarBucketOpenActionContract,
  type SidebarBucketOpenApi,
} from "./sidebarBucketOpenActions.js";

interface SidebarBucketOpenActionsOptions {
  activeTab?: BrowseTabState;
  api: SidebarBucketOpenApi;
  applySnapshot(next: RendererSnapshot): void;
  clearSidebarNavigationState(): void;
  directJumpRequests: {
    invalidateDirectJumpRequest(): void;
  };
  latestActiveTab(): BrowseTabState | undefined;
  latestSnapshot(): RendererSnapshot | undefined;
  loadAllRequests: {
    invalidateLoadAllRequest(): void;
  };
  pageListRequests: {
    invalidatePageListRequest(): void;
  };
  tabActivationRequests: {
    beginTabActivationRequest(): number;
    isCurrentTabActivationRequest(requestId: number): boolean;
  };
  refreshPrefix(tab: BrowseTabState): Promise<void>;
  setObjectPage(update: ObjectPageUpdater): void;
  showBucketContextMenu(menu: BucketContextMenuState): void;
}

export interface SidebarBucketOpenActions {
  openBucketContextMenu(bucket: BucketSummary, event: MouseEvent): void;
  openBucketFromAuxClick(bucket: string, event: MouseEvent): void;
  openBucketInNewTab(bucket: string): Promise<void>;
}

export function useSidebarBucketOpenActions({
  activeTab,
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
}: SidebarBucketOpenActionsOptions): SidebarBucketOpenActions {
  const actions: SidebarBucketOpenActionContract = createSidebarBucketOpenActions({
    activeTab,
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
  const eventActions = createSidebarBucketOpenEventActions(actions);

  return {
    openBucketContextMenu: eventActions.openBucketContextMenu,
    openBucketFromAuxClick: eventActions.openBucketFromAuxClick,
    openBucketInNewTab: actions.openBucketInNewTab,
  };
}

export interface SidebarBucketOpenEventActions {
  openBucketContextMenu(bucket: BucketSummary, event: MouseEvent): void;
  openBucketFromAuxClick(bucket: string, event: MouseEvent): void;
}

export function createSidebarBucketOpenEventActions(
  actions: SidebarBucketOpenActionContract,
): SidebarBucketOpenEventActions {
  return {
    openBucketContextMenu(bucket, event): void {
      const target = event.currentTarget;
      if (typeof HTMLElement !== "undefined" && target instanceof HTMLElement) {
        target.focus({ preventScroll: true });
      }
      stopBucketOpenEvent(event);
      actions.openBucketContextMenu(bucket, event);
    },
    openBucketFromAuxClick(bucket, event): void {
      if (actions.openBucketFromAuxClick(bucket, event)) {
        stopBucketOpenEvent(event);
      }
    },
  };
}

function stopBucketOpenEvent(event: MouseEvent): void {
  event.preventDefault();
  event.stopPropagation();
}
