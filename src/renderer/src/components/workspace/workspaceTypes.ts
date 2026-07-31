import type { RefObject } from "react";
import type { AppState, BrowseTabState, HeadObjectDetails } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type {
  LoadAllRequestState,
  ObjectDetailsRequestState,
  PageListRequestState,
} from "../../state/requestLifecycleStore.js";
import type { BrowserPanelActions } from "../browser/shell/useBrowserPanelActions.js";
import type { BrowserViewModel } from "../browser/shell/useBrowserViewModel.js";
import type { InspectorPanelActions } from "../browser/details/useInspectorPanelActions.js";
import type { StatusWarning } from "../chrome/StatusWarningStack.js";
import type { WorkspaceTopBarActions } from "../chrome/useWorkspaceTopBarActions.js";
import type { TransferActivityActions } from "../transfers/useTransferActivityActions.js";

export interface WorkspaceProps {
  actions: {
    browser: BrowserPanelActions;
    inspector: InspectorPanelActions;
    onToggleTransfers(): void;
    topBar: WorkspaceTopBarActions;
    transferActivity: TransferActivityActions;
  };
  browser: Pick<
    BrowserViewModel,
    | "activeRowElementId"
    | "browserStatusLocation"
    | "canRefreshEmptyState"
    | "emptyState"
    | "emptyRefreshLabel"
    | "focusedVisibleRowId"
    | "selectedRowIdSet"
    | "selectedRows"
    | "tableSort"
    | "visibleRows"
  > & {
    loadAllRequest?: LoadAllRequestState;
    pageListRequest?: PageListRequestState;
  };
  inspector: {
    details?: HeadObjectDetails;
    modalOverlayOpen: boolean;
    previewPending: boolean;
    request?: ObjectDetailsRequestState;
  };
  layout: Pick<AppState["layout"], "inspectorOpen" | "transferDrawerOpen">;
  page: ObjectPageState;
  refs: {
    filterInputRef: RefObject<HTMLInputElement | null>;
    pathInputRef: RefObject<HTMLInputElement | null>;
    tableRef: RefObject<HTMLDivElement | null>;
  };
  tab?: BrowseTabState;
  tabs: BrowseTabState[];
  warnings: {
    items: readonly StatusWarning[];
    onDismiss(key: string): void;
  };
}
