import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, BucketSummary, RendererSnapshot } from "../../../../shared/types.js";
import type { BucketContextMenuState } from "../../state/contextMenuStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export interface PointerPosition {
  clientX: number;
  clientY: number;
}

export interface AuxiliaryClick {
  button: number;
}

export type SidebarBucketOpenApi = Pick<BuckyApi, "updateTab">;

export interface SidebarBucketOpenActions {
  openBucketContextMenu(bucket: BucketSummary, position: PointerPosition): void;
  openBucketFromAuxClick(bucket: string, click: AuxiliaryClick): boolean;
  openBucketInNewTab(bucket: string): Promise<void>;
}

export interface SidebarBucketOpenActionOptions {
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
