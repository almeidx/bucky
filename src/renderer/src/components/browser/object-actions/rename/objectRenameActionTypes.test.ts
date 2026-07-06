import { describe, expectTypeOf, it } from "vitest";
import type {
  FocusUpdater,
  ObjectRenameActions,
  ObjectRenameActionsOptions,
} from "./objectRenameActionTypes.js";
import { useObjectRenameActions } from "./useObjectRenameActions.js";

describe("object rename action types", () => {
  it("matches the public hook contract", () => {
    expectTypeOf<
      Parameters<typeof useObjectRenameActions>[0]
    >().toEqualTypeOf<ObjectRenameActionsOptions>();
    expectTypeOf<ReturnType<typeof useObjectRenameActions>>().toEqualTypeOf<ObjectRenameActions>();
  });

  it("keeps focus updater compatibility", () => {
    expectTypeOf<FocusUpdater<string>>().toEqualTypeOf<
      string | undefined | ((current: string | undefined) => string | undefined)
    >();
    expectTypeOf<FocusUpdater<number>>().toEqualTypeOf<
      number | undefined | ((current: number | undefined) => number | undefined)
    >();
  });
});
