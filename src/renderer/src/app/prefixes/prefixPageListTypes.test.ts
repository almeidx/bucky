import { describe, expectTypeOf, it } from "vitest";
import type { PrefixPageListActions, PrefixPageListActionsOptions } from "./prefixPageListTypes.js";
import { usePrefixPageListActions } from "./usePrefixPageListActions.js";

describe("prefixPageListTypes", () => {
  it("keeps the hook options and result aligned with the public prefix page-list contracts", () => {
    expectTypeOf<
      Parameters<typeof usePrefixPageListActions>[0]
    >().toEqualTypeOf<PrefixPageListActionsOptions>();
    expectTypeOf<
      ReturnType<typeof usePrefixPageListActions>
    >().toEqualTypeOf<PrefixPageListActions>();
  });
});
