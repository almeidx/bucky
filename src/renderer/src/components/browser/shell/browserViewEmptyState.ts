import type { BrowseTabState } from "../../../../../shared/types.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";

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
