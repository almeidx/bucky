import { describe, expectTypeOf, it } from "vitest";
import type {
  ObjectDeleteActions,
  ObjectDeleteActionsOptions,
  ObjectDeleteApi,
} from "./objectDeleteActionRunner.js";
import type {
  ObjectDeleteActions as ObjectDeleteActionsSource,
  ObjectDeleteActionsOptions as ObjectDeleteActionsOptionsSource,
  ObjectDeleteApi as ObjectDeleteApiSource,
} from "./objectDeleteActionTypes.js";

describe("objectDeleteActionRunner contracts", () => {
  it("re-exports object delete action contracts", () => {
    expectTypeOf<ObjectDeleteActions>().toEqualTypeOf<ObjectDeleteActionsSource>();
    expectTypeOf<ObjectDeleteActionsOptions>().toEqualTypeOf<ObjectDeleteActionsOptionsSource>();
    expectTypeOf<ObjectDeleteApi>().toEqualTypeOf<ObjectDeleteApiSource>();
  });
});
