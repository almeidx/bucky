import type {
  BrowseLocation,
  BrowseTabState,
  SortColumn,
  SortDirection,
} from "../../shared/types.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import { normalizeString } from "./stateStoreNormalizationPrimitives.js";
import { normalizeConnectionId } from "./stateStoreTabIdentityNormalization.js";

export function normalizeTabSort(input: unknown): BrowseTabState["sort"] {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return undefined;
  }
  const sort = input as Partial<NonNullable<BrowseTabState["sort"]>>;
  if (!isSortColumn(sort.column) || !isSortDirection(sort.direction)) {
    return undefined;
  }
  return {
    column: sort.column,
    direction: sort.direction,
    complete: sort.complete === true,
  };
}

export function normalizeTabHistory(input: unknown): BrowseLocation[] {
  if (!Array.isArray(input)) {
    return [];
  }
  return input
    .filter(
      (item): item is Partial<BrowseLocation> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    )
    .map(normalizeHistoryLocation)
    .filter((item): item is BrowseLocation => Boolean(item));
}

function normalizeHistoryLocation(item: Partial<BrowseLocation>): BrowseLocation | undefined {
  const connectionId = normalizeConnectionId(item.connectionId);
  const bucket = normalizeOptionalTrimmedString(item.bucket);
  if (!connectionId || !bucket) {
    return undefined;
  }
  return {
    connectionId,
    bucket,
    prefix: normalizeString(item.prefix, ""),
  };
}

function isSortColumn(value: unknown): value is SortColumn {
  return (
    value === "name" ||
    value === "type" ||
    value === "size" ||
    value === "lastModified" ||
    value === "storageClass"
  );
}

function isSortDirection(value: unknown): value is SortDirection {
  return value === "asc" || value === "desc";
}
