import { describe, expectTypeOf, it } from "vitest";
import type {
  OptimisticDeleteActions,
  OptimisticDeleteActionsOptions,
  OptimisticDeleteApi,
} from "./optimisticDeleteActionRunner.js";
import type {
  OptimisticDeleteActions as OptimisticDeleteActionsSource,
  OptimisticDeleteActionsOptions as OptimisticDeleteActionsOptionsSource,
  OptimisticDeleteApi as OptimisticDeleteApiSource,
} from "./optimisticDeleteActionTypes.js";

describe("optimisticDeleteActionRunner contracts", () => {
  it("re-exports optimistic delete runner action contracts", () => {
    expectTypeOf<OptimisticDeleteActions>().toEqualTypeOf<OptimisticDeleteActionsSource>();
    expectTypeOf<OptimisticDeleteActionsOptions>().toEqualTypeOf<OptimisticDeleteActionsOptionsSource>();
    expectTypeOf<OptimisticDeleteApi>().toEqualTypeOf<OptimisticDeleteApiSource>();
  });
});
