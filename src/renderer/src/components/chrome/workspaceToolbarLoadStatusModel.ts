import { formatCount } from "../../../../shared/modelFormatting.js";
import { estimateLoadAll } from "../../../../shared/modelPlans.js";
import type { LoadAllReason } from "../../app/load-all/loadAllTypes.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export interface WorkspaceToolbarLoadStatusModel {
  filterScopeText?: string;
  loadAllAction?: WorkspaceToolbarLoadAllAction;
  loadedCountText: string;
  loading: boolean;
}

export interface WorkspaceToolbarLoadAllAction {
  ariaLabel: string;
  label: string;
  reason: LoadAllReason;
  title: string;
}

export interface WorkspaceToolbarLoadStatusModelOptions {
  filterText: string;
  page: Pick<ObjectPageState, "fullyLoaded" | "isTruncated" | "loading" | "rows">;
  visibleRowCount: number;
}

export function buildWorkspaceToolbarLoadStatusModel({
  filterText,
  page,
  visibleRowCount,
}: WorkspaceToolbarLoadStatusModelOptions): WorkspaceToolbarLoadStatusModel {
  const filtered = Boolean(filterText);
  const loadAllAction = loadAllActionForPage(page, filtered);
  return {
    filterScopeText: filterScopeTextForPage(page, filtered),
    loadAllAction,
    loadedCountText: `${formatCount(visibleRowCount)} / ${formatCount(page.rows.length)}`,
    loading: page.loading,
  };
}

function filterScopeTextForPage(
  page: Pick<ObjectPageState, "fullyLoaded" | "isTruncated" | "rows">,
  filtered: boolean,
): string | undefined {
  if (page.isTruncated && !page.fullyLoaded) {
    return `${filtered ? "Filtering" : "Showing"} ${formatCount(page.rows.length)} loaded rows; more may exist.`;
  }
  if (page.fullyLoaded && filtered) {
    return `Filtering all ${formatCount(page.rows.length)} rows`;
  }
  return undefined;
}

function loadAllActionForPage(
  page: Pick<ObjectPageState, "fullyLoaded" | "isTruncated" | "rows">,
  filtered: boolean,
): WorkspaceToolbarLoadAllAction | undefined {
  if (!page.isTruncated || page.fullyLoaded) {
    return undefined;
  }
  return {
    ariaLabel: filtered ? "Load all and filter" : "Load all rows",
    label: filtered ? "Load all and filter" : "Load all",
    reason: filtered ? "filter" : "manual",
    title: estimateLoadAll(page.rows.length, page.isTruncated).message,
  };
}
