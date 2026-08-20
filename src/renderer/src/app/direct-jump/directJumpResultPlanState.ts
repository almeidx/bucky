import type { BrowseTabState, DirectJumpResult, ObjectRow } from "../../../../shared/types.js";
import { historyForDestination } from "../../state/browseTabNavigationHelpers.js";
import type { DialogSource } from "../../state/dialogSources.js";

export interface DirectJumpResultPlan {
  nextTab: BrowseTabState;
  selectedRow: ObjectRow | undefined;
  targetSource: DialogSource;
}

export function selectedDirectJumpRow(
  result: Pick<DirectJumpResult, "rows" | "selectedKey">,
): ObjectRow | undefined {
  return result.selectedKey && result.rows
    ? result.rows.rows.find((row) => row.key === result.selectedKey && row.type !== "prefix")
    : undefined;
}

export function directJumpTargetSource(
  source: DialogSource,
  result: Pick<DirectJumpResult, "bucket" | "prefix">,
): DialogSource {
  return {
    tabId: source.tabId,
    connectionId: source.connectionId,
    bucket: result.bucket,
    prefix: result.prefix,
  };
}

export function directJumpTabState(
  tab: BrowseTabState,
  result: Pick<DirectJumpResult, "bucket" | "prefix" | "selectedKey">,
  selectedRow: ObjectRow | undefined,
): BrowseTabState {
  const destination = {
    connectionId: tab.connectionId,
    bucket: result.bucket,
    prefix: result.prefix,
  };

  return {
    ...tab,
    bucket: result.bucket,
    prefix: result.prefix,
    sort: undefined,
    selectedKeys: result.selectedKey ? [result.selectedKey] : [],
    selectedRowIds: selectedRow ? [selectedRow.id] : [],
    loaded: true,
    ...historyForDestination(tab, destination),
  };
}

export function directJumpResultPlan(
  tab: BrowseTabState,
  source: DialogSource,
  result: DirectJumpResult,
): DirectJumpResultPlan {
  const selectedRow = selectedDirectJumpRow(result);
  return {
    nextTab: directJumpTabState(tab, result, selectedRow),
    selectedRow,
    targetSource: directJumpTargetSource(source, result),
  };
}
