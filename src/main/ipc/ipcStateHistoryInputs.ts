import type { BrowseLocation, ConnectionId } from "../../shared/types.js";
import {
  isRecord,
  normalizeOptionalStateId,
  normalizeRequiredStateString,
} from "./ipcStateInputPrimitives.js";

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
