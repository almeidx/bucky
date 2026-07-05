import { describe, expect, expectTypeOf, it } from "vitest";
import {
  createPrefixPrefetchActions,
  type PrefixPrefetchActions,
  type PrefixPrefetchPageListRequests,
} from "./prefixPrefetchRunner.js";
import { createPrefixPrefetchActions as createPrefixPrefetchActionsSource } from "./prefixPrefetchActionFactory.js";
import type {
  PrefixPrefetchActions as PrefixPrefetchActionsSource,
  PrefixPrefetchPageListRequests as PrefixPrefetchPageListRequestsSource,
} from "./prefixPrefetchTypes.js";

describe("prefixPrefetchRunner barrel", () => {
  it("re-exports the prefix prefetch action factory and contracts", () => {
    expect(createPrefixPrefetchActions).toBe(createPrefixPrefetchActionsSource);
    expectTypeOf<PrefixPrefetchActions>().toEqualTypeOf<PrefixPrefetchActionsSource>();
    expectTypeOf<PrefixPrefetchPageListRequests>().toEqualTypeOf<PrefixPrefetchPageListRequestsSource>();
  });
});
