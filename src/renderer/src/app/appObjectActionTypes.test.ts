import { describe, expectTypeOf, it } from "vitest";
import type { AppObjectActions, AppObjectActionsOptions } from "./appObjectActionTypes.js";
import { useAppObjectActions } from "./useAppObjectActions.js";

describe("app object action types", () => {
  it("matches the public hook contract", () => {
    expectTypeOf<
      Parameters<typeof useAppObjectActions>[0]
    >().toEqualTypeOf<AppObjectActionsOptions>();
    expectTypeOf<ReturnType<typeof useAppObjectActions>>().toEqualTypeOf<AppObjectActions>();
  });
});
