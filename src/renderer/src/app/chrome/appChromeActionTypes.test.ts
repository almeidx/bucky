import { describe, expectTypeOf, it } from "vitest";
import type { AppChromeActions, AppChromeActionsOptions } from "./appChromeActionTypes.js";
import { useAppChromeActions } from "./useAppChromeActions.js";

describe("appChromeActionTypes", () => {
  it("keeps the hook options and result aligned with the public chrome action contracts", () => {
    expectTypeOf<
      Parameters<typeof useAppChromeActions>[0]
    >().toEqualTypeOf<AppChromeActionsOptions>();
    expectTypeOf<ReturnType<typeof useAppChromeActions>>().toEqualTypeOf<AppChromeActions>();
  });
});
