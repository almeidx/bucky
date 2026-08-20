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
  return { ...current, loading: true, status: "Loading next page." };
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
  return {
    rows,
    continuationToken: result.continuationToken,
    isTruncated: result.isTruncated,
    loading: false,
    status: reachedCeiling
      ? `Loaded ${formatCount(rows.length)} rows; row soft ceiling reached.`
      : result.statusMessage,
    fullyLoaded: !result.isTruncated,
  };
}

export function prefixPrefetchFailureState(error: unknown): PrefixPrefetchFailureState {
  const normalized = normalizedProviderError(error);
  return {
    normalized,
    status:
      normalized?.message ?? (error instanceof Error ? error.message : "Next page load failed."),
  };
}
