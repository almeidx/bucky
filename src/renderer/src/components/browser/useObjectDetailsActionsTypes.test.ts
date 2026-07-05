import { describe, expectTypeOf, it } from "vitest";
import type {
  ObjectDetailsActions as ObjectDetailsActionsSource,
  ObjectDetailsActionsOptions as ObjectDetailsActionsOptionsSource,
  ObjectDetailsApi as ObjectDetailsApiSource,
  ObjectDetailsRequests as ObjectDetailsRequestsSource,
} from "./objectDetailsActionTypes.js";
import type {
  ObjectDetailsActions,
  ObjectDetailsActionsOptions,
  ObjectDetailsApi,
  ObjectDetailsRequests,
} from "./useObjectDetailsActions.js";
import { useObjectDetailsActions } from "./useObjectDetailsActions.js";

describe("useObjectDetailsActions contracts", () => {
  it("preserves the public object-details action contracts", () => {
    expectTypeOf<ObjectDetailsActions>().toEqualTypeOf<ObjectDetailsActionsSource>();
    expectTypeOf<ObjectDetailsActionsOptions>().toEqualTypeOf<ObjectDetailsActionsOptionsSource>();
    expectTypeOf<ObjectDetailsApi>().toEqualTypeOf<ObjectDetailsApiSource>();
    expectTypeOf<ObjectDetailsRequests>().toEqualTypeOf<ObjectDetailsRequestsSource>();
    expectTypeOf<
      Parameters<typeof useObjectDetailsActions>[0]
    >().toEqualTypeOf<ObjectDetailsActionsOptionsSource>();
    expectTypeOf<
      ReturnType<typeof useObjectDetailsActions>
    >().toEqualTypeOf<ObjectDetailsActionsSource>();
  });
});
