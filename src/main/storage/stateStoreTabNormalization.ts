import type { BrowseTabState } from "../../shared/types.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import {
  normalizeBoolean,
  normalizeString,
  normalizeStringList,
} from "./stateStoreNormalizationPrimitives.js";
import { normalizeConnectionId, normalizeTabId } from "./stateStoreTabIdentityNormalization.js";
import { normalizeTabHistory, normalizeTabSort } from "./stateStoreTabViewNormalization.js";

export { normalizeOptionalTabId } from "./stateStoreNormalizationPrimitives.js";

export function normalizeRuntimeTab(input: Partial<BrowseTabState>): BrowseTabState {
  return normalizeTab(input, { restoreShell: false });
}

export function normalizeRestoredTabs(input: unknown[]): BrowseTabState[] {
  const seen = new Set<string>();
  return input
    .filter(
      (tab): tab is Partial<BrowseTabState> =>
        Boolean(tab) && typeof tab === "object" && !Array.isArray(tab),
    )
    .map((tab) => {
      const normalized = normalizeTab(tab, { restoreShell: true });
      if (!seen.has(normalized.id)) {
        seen.add(normalized.id);
        return normalized;
      }
      let id = normalizeTabId(undefined);
      while (seen.has(id)) {
        id = normalizeTabId(undefined);
      }
      seen.add(id);
      return { ...normalized, id };
    });
}

function normalizeTab(
  input: Partial<BrowseTabState>,
  options: { restoreShell: boolean },
): BrowseTabState {
  return {
    id: normalizeTabId(input.id),
    connectionId: normalizeConnectionId(input.connectionId),
    bucket: normalizeOptionalTrimmedString(input.bucket),
    prefix: normalizeString(input.prefix, ""),
    filterText: normalizeString(input.filterText, ""),
    sort: normalizeTabSort(input.sort),
    selectedKeys: normalizeStringList(input.selectedKeys),
    selectedRowIds: normalizeStringList(input.selectedRowIds),
    loaded: options.restoreShell ? false : normalizeBoolean(input.loaded, false),
    historyBack: normalizeTabHistory(input.historyBack),
    historyForward: normalizeTabHistory(input.historyForward),
  };
}
