import type { BrowseTabState } from "../../../../../shared/types.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";

export type BrowserEmptyStateModel =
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
  activeTab: Pick<BrowseTabState, "filterText"> | undefined,
  page: Pick<ObjectPageState, "rows" | "status">,
  visibleRowCount: number,
): BrowserEmptyStateModel {
  const hasActiveFilter = Boolean(activeTab?.filterText.trim());
  if (hasActiveFilter && page.rows.length > 0 && visibleRowCount === 0) {
    return {
      description:
        "Filtering applies only to loaded rows. Clear the filter to show the rows currently loaded.",
      kind: "filtered",
      title: "No matches in loaded rows",
    };
  }

  return { description: page.status, kind: "prefix" };
}

export function canRefreshBrowserEmptyState(
  activeTab: BrowseTabState | undefined,
  page: Pick<ObjectPageState, "loading" | "rows" | "status">,
): boolean {
  return (
    Boolean(activeTab?.connectionId && activeTab.bucket) &&
    !page.loading &&
    page.rows.length === 0 &&
    page.status !== "End of prefix."
  );
}

export function browserEmptyRefreshLabel(page: Pick<ObjectPageState, "status">): string {
  return page.status === "Refresh to load." ? "Refresh to load" : "Retry refresh";
}
