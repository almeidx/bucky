import { type BrowseLocation, type BrowseTabState, type ConnectionId } from "../../shared/types.js";
import {
  isRecord,
  normalizeOptionalStateId,
  normalizeRequiredBoolean,
  normalizeRequiredStateString,
  normalizeRequiredTabId,
} from "./ipcStateInputPrimitives.js";

const INVALID_STATE_TAB_ERROR = "State tab input must be an object.";
const INVALID_SELECTED_KEYS_ERROR = "Selected keys entries must be strings.";
const INVALID_SELECTED_ROW_IDS_ERROR = "Selected row ids entries must be strings.";

export function normalizeStateTab(input: unknown): BrowseTabState {
  if (!isRecord(input)) {
    throw new Error(INVALID_STATE_TAB_ERROR);
  }
  const tab: BrowseTabState = {
    id: normalizeRequiredTabId(input.id),
    prefix: normalizeRequiredStateString(input.prefix, "Tab prefix"),
    filterText: normalizeRequiredStateString(input.filterText, "Tab filter text"),
    selectedKeys: normalizeSelectedKeys(input.selectedKeys),
    loaded: normalizeRequiredBoolean(input.loaded, "Tab loaded state"),
  };
  const selectedRowIds = normalizeSelectedRowIds(input.selectedRowIds);
  if (selectedRowIds !== undefined) {
    tab.selectedRowIds = selectedRowIds;
  }
  const connectionId = normalizeOptionalStateId(input.connectionId, "Connection id");
  if (connectionId) {
    tab.connectionId = connectionId as ConnectionId;
  }
  const bucket = normalizeOptionalStateId(input.bucket, "Bucket");
  if (bucket) {
    tab.bucket = bucket;
  }
  const sort = normalizeStateSort(input.sort);
  if (sort) {
    tab.sort = sort;
  }
  const historyBack = normalizeOptionalNavigationHistory(input.historyBack);
  if (historyBack) {
    tab.historyBack = historyBack;
  }
  const historyForward = normalizeOptionalNavigationHistory(input.historyForward);
  if (historyForward) {
    tab.historyForward = historyForward;
  }
  return tab;
}

function normalizeSelectedKeys(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new Error("Selected keys must be an array.");
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new Error(INVALID_SELECTED_KEYS_ERROR);
    }
    return item;
  });
}

function normalizeSelectedRowIds(value: unknown): string[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new Error("Selected row ids must be an array.");
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new Error(INVALID_SELECTED_ROW_IDS_ERROR);
    }
    return item;
  });
}

function normalizeStateSort(value: unknown): BrowseTabState["sort"] {
  if (value === undefined) {
    return undefined;
  }
  if (!isRecord(value)) {
    throw new Error("Sort state must be an object.");
  }
  if (!isSortColumn(value.column)) {
    throw new Error("Sort column is not supported.");
  }
  if (value.direction !== "asc" && value.direction !== "desc") {
    throw new Error("Sort direction is not supported.");
  }
  return {
    column: value.column,
    direction: value.direction,
    complete: normalizeRequiredBoolean(value.complete, "Sort complete state"),
  };
}

function isSortColumn(value: unknown): value is NonNullable<BrowseTabState["sort"]>["column"] {
  return (
    value === "name" ||
    value === "type" ||
    value === "size" ||
    value === "lastModified" ||
    value === "storageClass"
  );
}

const INVALID_HISTORY_ERROR = "Navigation history must be an array.";
const INVALID_HISTORY_ITEM_ERROR = "Navigation history entries must be objects.";

export function normalizeOptionalNavigationHistory(value: unknown): BrowseLocation[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new Error(INVALID_HISTORY_ERROR);
  }
  return value.map(normalizeNavigationHistoryItem);
}

function normalizeNavigationHistoryItem(value: unknown): BrowseLocation {
  if (!isRecord(value)) {
    throw new Error(INVALID_HISTORY_ITEM_ERROR);
  }
  const item: BrowseLocation = {
    prefix: normalizeRequiredStateString(value.prefix, "Navigation history prefix"),
  };
  const connectionId = normalizeOptionalStateId(value.connectionId, "Connection id");
  if (connectionId) {
    item.connectionId = connectionId as ConnectionId;
  }
  const bucket = normalizeOptionalStateId(value.bucket, "Bucket");
  if (bucket) {
    item.bucket = bucket;
  }
  return item;
}
