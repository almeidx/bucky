import { formatItemCount, formatSelectionCount } from "../../../formatters.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import type {
  LoadAllRequestState,
  PageListRequestState,
} from "../../../state/requestLifecycleStore.js";

export interface BrowserStatusBarModel {
  contextItems: BrowserStatusBarTextItem[];
  loadAllCancelButton?: BrowserStatusBarButtonModel;
  pageListCancelButton?: BrowserStatusBarButtonModel;
  summaryItems: BrowserStatusBarTextItem[];
}

export interface BrowserStatusBarButtonModel {
  ariaLabel: string;
  disabled: boolean;
  label: string;
}

export interface BrowserStatusBarTextItem {
  key: string;
  label: string;
}

export interface BrowserStatusBarModelOptions {
  loadAllRequest?: LoadAllRequestState;
  page: Pick<ObjectPageState, "isTruncated" | "loading" | "rows" | "status">;
  pageListRequest?: PageListRequestState;
  selectedRowCount: number;
  statusLocation?: string;
}

export function buildBrowserStatusBarModel({
  loadAllRequest,
  page,
  pageListRequest,
  selectedRowCount,
  statusLocation,
}: BrowserStatusBarModelOptions): BrowserStatusBarModel {
  const loadingWithoutRows = page.loading && page.rows.length === 0;
  const refreshingExistingRows = pageListRequest?.kind === "refresh" && page.rows.length > 0;
  return {
    contextItems: [
      {
        key: "truncation",
        label: page.loading
          ? loadingWithoutRows
            ? "Loading"
            : "Refreshing"
          : page.isTruncated
            ? "More available"
            : "Complete",
      },
      ...(statusLocation ? [{ key: "location", label: statusLocation }] : []),
    ],
    loadAllCancelButton: loadAllRequest
      ? {
          ariaLabel: "Cancel load all rows",
          disabled: loadAllRequest.canceling,
          label: loadAllRequest.canceling ? "Canceling" : "Cancel load all",
        }
      : undefined,
    pageListCancelButton: pageListRequest
      ? {
          ariaLabel:
            pageListRequest.kind === "prefetch"
              ? "Cancel next page load"
              : refreshingExistingRows
                ? "Cancel refresh"
                : "Cancel prefix load",
          disabled: pageListRequest.canceling,
          label: pageListRequest.canceling
            ? refreshingExistingRows
              ? "Canceling refresh"
              : "Canceling"
            : refreshingExistingRows
              ? "Cancel refresh"
              : "Cancel load",
        }
      : undefined,
    summaryItems: [
      {
        key: "items",
        label: loadingWithoutRows ? "Loading items" : formatItemCount(page.rows.length),
      },
      { key: "selection", label: formatSelectionCount(selectedRowCount) },
      { key: "status", label: page.status },
    ],
  };
}
