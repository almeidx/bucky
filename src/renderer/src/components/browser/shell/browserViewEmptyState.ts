import type { BrowseTabState } from "../../../../../shared/types.js";
import { isResolvingFieldDirectJumpObjectPage } from "../../../app/direct-jump/directJumpState.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import { REFRESHING_OBJECTS_STATUS } from "../../../app/prefixes/prefixRefreshState.js";

export type BrowserEmptyStateModel =
  | {
      description: string;
      kind: "unbound";
      title: string;
    }
  | {
      description: string;
      kind: "prefix";
    }
  | {
      description: string;
      kind: "filtered";
      title: string;
    };

export function browserEmptyStateModel(
  activeTab: Pick<BrowseTabState, "bucket" | "connectionId" | "filterText"> | undefined,
  page: Pick<
    ObjectPageState,
    "directJumpFeedback" | "directJumpPreviousStatus" | "loading" | "rows" | "status"
  >,
  visibleRowCount: number,
): BrowserEmptyStateModel {
  const status = isResolvingFieldDirectJumpObjectPage(page)
    ? (page.directJumpPreviousStatus ?? page.status)
    : page.status;
  if (!activeTab?.connectionId) {
    return {
      description: "Select a connection in the sidebar to browse its buckets and objects.",
      kind: "unbound",
      title: status,
    };
  }

  if (!activeTab.bucket) {
    return {
      description: "Choose a bucket from Navigation to browse its objects.",
      kind: "prefix",
    };
  }

  const hasActiveFilter = Boolean(activeTab?.filterText.trim());
  if (hasActiveFilter && page.rows.length > 0 && visibleRowCount === 0) {
    return {
      description: "Try another filter or clear it.",
      kind: "filtered",
      title: "No matches in loaded rows",
    };
  }

  return { description: status, kind: "prefix" };
}

export function canRefreshBrowserEmptyState(
  activeTab: BrowseTabState | undefined,
  page: Pick<ObjectPageState, "loading" | "rows" | "status">,
): boolean {
  return (
    Boolean(activeTab?.connectionId && activeTab.bucket) &&
    (!page.loading || page.status === REFRESHING_OBJECTS_STATUS) &&
    page.rows.length === 0 &&
    page.status !== "End of prefix."
  );
}

export function browserEmptyRefreshLabel(page: Pick<ObjectPageState, "status">): string {
  return page.status === "Refresh to load." ? "Refresh to load" : "Retry refresh";
}
