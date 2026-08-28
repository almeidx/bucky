import { formatItemCount, formatSelectionCount } from "../../../formatters.js";
import { isResolvingFieldDirectJumpObjectPage } from "../../../app/direct-jump/directJumpState.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import type {
  LoadAllRequestState,
  PageListRequestState,
} from "../../../state/requestLifecycleStore.js";

export interface BrowserStatusBarModel {
  announcement?: string;
  contextItems: BrowserStatusBarTextItem[];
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
  page: Pick<
    ObjectPageState,
    | "continuationMessage"
    | "directJumpFeedback"
    | "isTruncated"
    | "loading"
    | "rows"
    | "status"
    | "transition"
  >;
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
  const resolvingDirectJump = isResolvingFieldDirectJumpObjectPage(page);
  const loadingWithoutRows = page.loading && page.rows.length === 0 && !resolvingDirectJump;
  const navigating = page.loading && page.transition === "navigation";
  const refreshingExistingRows = pageListRequest?.kind === "refresh" && page.rows.length > 0;
  const prefetching = pageListRequest?.kind === "prefetch";
  const continuationActive = prefetching || page.status === page.continuationMessage;
  const activeLoadAllProgress = Boolean(
    loadAllRequest &&
    (page.status === "Canceling load all." || page.status.startsWith("Loading all rows")),
  );
  return {
    announcement:
      page.rows.length === 0 || refreshingExistingRows || activeLoadAllProgress
        ? page.status
        : undefined,
    contextItems: [
      ...(page.rows.length === 0 && !refreshingExistingRows && !resolvingDirectJump && !navigating
        ? [
            {
              key: "truncation",
              label: page.loading ? "Loading" : page.isTruncated ? "More available" : "Complete",
            },
          ]
        : []),
      ...(statusLocation ? [{ key: "location", label: statusLocation }] : []),
    ],
    pageListCancelButton:
      pageListRequest && pageListRequest.kind !== "prefetch" && !refreshingExistingRows
        ? {
            ariaLabel: "Cancel prefix load",
            disabled: pageListRequest.canceling,
            label: pageListRequest.canceling ? "Canceling" : "Cancel load",
          }
        : undefined,
    summaryItems: navigating
      ? []
      : [
          {
            key: "items",
            label: loadingWithoutRows ? "Loading items" : formatItemCount(page.rows.length),
          },
          { key: "selection", label: formatSelectionCount(selectedRowCount) },
          ...(page.rows.length === 0 ||
          refreshingExistingRows ||
          continuationActive ||
          activeLoadAllProgress ||
          resolvingDirectJump
            ? []
            : [{ key: "status", label: page.status }]),
        ],
  };
}
