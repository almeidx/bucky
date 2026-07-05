import { createPrefetchNextPageAction } from "./prefixPrefetchAction.js";
import type { PrefixPrefetchActions, PrefixPrefetchActionsOptions } from "./prefixPrefetchTypes.js";

export function createPrefixPrefetchActions(
  options: PrefixPrefetchActionsOptions,
): PrefixPrefetchActions {
  return { prefetchNextPage: createPrefetchNextPageAction(options) };
}
