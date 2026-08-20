import { createDefaultTab } from "../../../../../shared/modelDefaults.js";
import { parentPrefixFor } from "../../../../../shared/modelPathHelpers.js";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { historyForDestination } from "../../../state/browseTabNavigationHelpers.js";

export function parentPrefixNavigationTab(tab: BrowseTabState): BrowseTabState {
  const destination = {
    connectionId: tab.connectionId,
    bucket: tab.bucket,
    prefix: parentPrefixFor(tab.prefix),
  };
  return {
    ...tab,
    prefix: destination.prefix,
    sort: undefined,
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    ...historyForDestination(tab, destination),
  };
}

export function prefixRowNavigationTab(
  tab: BrowseTabState,
  row: ObjectRow,
): BrowseTabState | undefined {
  if (row.type !== "prefix") {
    return undefined;
  }
  const destination = { connectionId: tab.connectionId, bucket: tab.bucket, prefix: row.key };
  return {
    ...tab,
    prefix: row.key,
    sort: undefined,
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    ...historyForDestination(tab, destination),
  };
}

export function prefixRowNewTab(tab: BrowseTabState, row: ObjectRow): BrowseTabState | undefined {
  if (row.type !== "prefix" || !tab.connectionId || !tab.bucket) {
    return undefined;
  }
  return {
    ...createDefaultTab(),
    connectionId: tab.connectionId,
    bucket: tab.bucket,
    prefix: row.key,
  };
}
