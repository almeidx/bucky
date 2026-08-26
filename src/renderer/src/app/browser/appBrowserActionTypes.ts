import type { RefObject } from "react";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowserNavigationActions } from "../../components/browser/navigation/useBrowserNavigationActions.js";
import type { BrowserPanelActions } from "../../components/browser/shell/useBrowserPanelActions.js";
import type { ObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import type { ObjectSelectionController } from "../../components/browser/selection/objectSelectionController.js";
import type { ObjectTableViewStateActions } from "../../components/browser/object-table/objectTableViewStateActions.js";
import type { ViewStateActions } from "../../components/browser/view-state/useViewStateActions.js";
import type { SidebarNavigationActions } from "../../components/chrome/useSidebarNavigationActions.js";
import type { TabLifecycleActions } from "../../components/chrome/useTabLifecycleActions.js";
import type { RowSoftCeilingActions } from "../../components/dialogs/useRowSoftCeilingActions.js";
import type {
  BucketContextMenuState,
  ContextMenuState,
  WorkspaceContextMenuState,
} from "../../state/contextMenuStore.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { PreviewRequestState } from "../../state/requestLifecycleStore.js";
import type { DirectJumpActions } from "../direct-jump/useDirectJumpActions.js";
import type { LoadAllActions } from "../load-all/useLoadAllActions.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";
import type {
  RegionAdoptionConfirmationActions,
  RegionAdoptionPromptActions,
} from "../region-adoption/useRegionAdoptionActions.js";
import type { BucketListActions } from "../buckets/useBucketListActions.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";
import type { BrowserRequestController } from "./useBrowserRequestController.js";

export interface AppBrowserActionsOptions {
  api: BuckyApi;
  browserRequests: BrowserRequestController;
  bucketActions: Pick<
    BucketListActions,
    | "invalidateBucketListRequest"
    | "loadBuckets"
    | "loadBucketsWithVisibleBucket"
    | "updateVisibleBucketStatus"
  >;
  contextMenuActions: {
    closeContextMenus(): void;
    showBucketContextMenu(menu: BucketContextMenuState): void;
    showContextMenu(menu: ContextMenuState): void;
    showWorkspaceContextMenu(menu: WorkspaceContextMenuState): void;
  };
  refs: {
    tableRef: RefObject<HTMLDivElement | null>;
  };
  regionPromptActions: RegionAdoptionPromptActions;
  rowSoftCeilingActions: Pick<
    RowSoftCeilingActions,
    "isRowSoftCeilingReached" | "openRowSoftCeilingDialog"
  >;
  setters: Pick<
    AppStoreLifecycle,
    | "setBuckets"
    | "setInspector"
    | "setObjectPage"
    | "setOpeningBucket"
    | "setPreview"
    | "setPreviewTarget"
    | "setSwitchingConnectionId"
  > & {
    setDialog(update: DialogStateUpdater): void;
    setPreviewRequest(update: PreviewRequestState | undefined): void;
  };
  snapshotActions: Pick<
    AppStoreLifecycle,
    "applyConfigSnapshot" | "applySnapshot" | "applyTabState" | "latestActiveTab" | "latestSnapshot"
  >;
}

export interface AppBrowserActions {
  browserNavigationActions: BrowserNavigationActions;
  browserPanelActions: BrowserPanelActions;
  directJumpActions: DirectJumpActions;
  loadAllActions: LoadAllActions;
  objectDetailsActions: ObjectDetailsActions;
  objectSelection: ObjectSelectionController;
  prefixPageListActions: PrefixPageListActions;
  regionAdoptionActions: RegionAdoptionConfirmationActions;
  sidebarNavigationActions: SidebarNavigationActions;
  tabLifecycleActions: TabLifecycleActions;
  tableViewStateActions: ObjectTableViewStateActions;
  viewStateActions: ViewStateActions;
}
