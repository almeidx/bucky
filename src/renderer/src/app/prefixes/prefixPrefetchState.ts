import { formatCount } from "../../../../shared/modelFormatting.js";
import type {
  BrowseTabState,
  ListPrefixResult,
  NormalizedError,
  ObjectRow,
} from "../../../../shared/types.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { normalizedProviderError } from "../state/appErrorState.js";
import { mergeRows } from "../state/appCollectionState.js";
import type { RegionRetryOptions } from "./prefixPageListTypes.js";

export interface PrefixPrefetchFailureState {
  normalized?: NormalizedError;
  status: string;
}

export function prefixPrefetchOptions(tab: BrowseTabState): RegionRetryOptions {
  return { source: dialogSourceFromTab(tab) };
}

export function loadingNextPageObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    continuationMessage: undefined,
    continuationStatus: undefined,
    loading: true,
    status: "Loading next page.",
  };
}

export function prefetchRowSoftCeilingObjectPage(current: ObjectPageState): ObjectPageState {
  const status = `Loaded ${formatCount(current.rows.length)} rows; row soft ceiling reached.`;
  return {
    ...current,
    continuationMessage: status,
    continuationStatus: "row-ceiling",
    loading: false,
    status,
  };
}

export function prefetchedNextPageRows(
  existingRows: ObjectRow[],
  result: ListPrefixResult,
): ObjectRow[] {
  return mergeRows(existingRows, result.rows);
}

export function prefetchedNextPageObjectPage(
  rows: ObjectRow[],
  result: ListPrefixResult,
  reachedCeiling: boolean,
): ObjectPageState {
  const status = reachedCeiling
    ? `Loaded ${formatCount(rows.length)} rows; row soft ceiling reached.`
    : `Loaded ${formatCount(rows.length)} rows. ${result.statusMessage}`;
  return {
    rows,
    continuationToken: result.continuationToken,
    continuationMessage: result.isTruncated ? status : undefined,
    continuationStatus: reachedCeiling ? "row-ceiling" : undefined,
    isTruncated: result.isTruncated,
    loading: false,
    status,
    fullyLoaded: !result.isTruncated,
  };
}

export function prefixPrefetchFailureState(error: unknown): PrefixPrefetchFailureState {
  const normalized = normalizedProviderError(error);
  return {
    normalized,
    status:
      "Couldn't load more objects: " +
      (normalized?.message ?? (error instanceof Error ? error.message : "The request failed.")),
  };
}
