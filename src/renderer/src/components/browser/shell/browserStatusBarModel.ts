import { formatItemCount, formatSelectionCount } from "../../../formatters.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import type {
  LoadAllRequestState,
  PageListRequestState,
} from "../../../state/requestLifecycleStore.js";

export interface BrowserStatusBarModel {
  announcement?: string;
  contextItems: BrowserStatusBarTextItem[];
  loadAllCancelButton?: BrowserStatusBarButtonModel;
  pageListCancelButton?: BrowserStatusBarButtonModel;
  retryNextPageButton?: BrowserStatusBarButtonModel;
  summaryItems: BrowserStatusBarTextItem[];
}

export interface BrowserStatusBarButtonModel {
  ariaLabel: string;
  disabled: boolean;
  label: string;
}

export interface BrowserStatusBarTextItem {
  busy?: boolean;
  key: string;
  label: string;
  variant?: "destructive" | "outline" | "secondary";
}

export interface BrowserStatusBarModelOptions {
  loadAllRequest?: LoadAllRequestState;
  page: Pick<ObjectPageState, "continuationStatus" | "isTruncated" | "loading" | "rows" | "status">;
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
  const prefetching = pageListRequest?.kind === "prefetch";
  const continuationItem = prefetching
    ? {
        busy: true,
        key: "continuation",
        label: "Loading more",
        variant: "secondary" as const,
      }
    : page.continuationStatus === "failed"
      ? { key: "continuation", label: "Load failed", variant: "destructive" as const }
      : page.continuationStatus === "row-ceiling"
        ? { key: "continuation", label: "Limit reached", variant: "secondary" as const }
        : undefined;
  return {
    announcement: refreshingExistingRows ? page.status : undefined,
    contextItems: [
      ...(refreshingExistingRows
        ? []
        : [
            {
              key: "truncation",
              label: prefetching
                ? page.isTruncated
                  ? "More available"
                  : "Complete"
                : page.loading
                ? loadingWithoutRows
                  ? "Loading"
                  : "Refreshing"
                : page.isTruncated
                  ? "More available"
                  : "Complete",
              variant: "outline" as const,
            },
          ]),
      ...(continuationItem ? [continuationItem] : []),
      ...(statusLocation ? [{ key: "location", label: statusLocation }] : []),
    ],
    loadAllCancelButton: loadAllRequest
      ? {
          ariaLabel: "Cancel load all rows",
          disabled: loadAllRequest.canceling,
          label: loadAllRequest.canceling ? "Canceling" : "Cancel load all",
        }
      : undefined,
    pageListCancelButton:
      pageListRequest && !refreshingExistingRows
        ? {
            ariaLabel:
              pageListRequest.kind === "prefetch" ? "Cancel next page load" : "Cancel prefix load",
            disabled: pageListRequest.canceling,
            label: pageListRequest.canceling ? "Canceling" : "Cancel load",
          }
        : undefined,
    retryNextPageButton:
      page.continuationStatus === "failed" && !page.loading && !pageListRequest && !loadAllRequest
        ? {
            ariaLabel: "Retry next page",
            disabled: false,
            label: "Retry",
          }
        : undefined,
    summaryItems: [
      {
        key: "items",
        label: loadingWithoutRows ? "Loading items" : formatItemCount(page.rows.length),
      },
      { key: "selection", label: formatSelectionCount(selectedRowCount) },
      ...(refreshingExistingRows ? [] : [{ key: "status", label: page.status }]),
    ],
  };
}
